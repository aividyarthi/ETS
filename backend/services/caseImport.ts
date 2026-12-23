import { createHash } from 'crypto';
import type { Transaction } from 'sequelize';
import { sequelize } from '../db.js';
import { HttpError } from '../http/errors.js';
import { Case, CaseImportMapping, CaseStep, Folder, Step } from '../models/index.js';
import { canonicalJson, record, recordChanges } from './audit.js';
import { folderPath, importCases, moveCases, updateCase, type CaseFields } from './cases.js';
import type { WriteContext } from './context.js';
import { createFolder } from './folders.js';
import { cleanText, type ImportSheet } from './importFile.js';
import { columnValues, rememberSettings, type ImportSettings, type SavedSettings } from './importMatch.js';
import { DEFAULT_CHOICES, type Failure, type ParsedCase } from './importRows.js';
import { assertNotArchived, lockProjectWrites } from './projects.js';
import { updateSteps, type StepChange } from './steps.js';

type StepText = { step: string; result: string };

/** What the import would do to one case. */
export interface PlanItem {
  /** The case's first row in the file; names the item. */
  row: number;
  kind: 'create' | 'update';
  caseId?: number;
  key: string | null;
  title: string;
  /** Per field, `folder` and `steps` included. For a new case `from` is null. */
  changes: Record<string, { from: unknown; to: unknown }>;
  /** Changed in the app since it was last imported. */
  editedHere: boolean;
  /** A new case whose title is already in its folder. */
  sameTitle: boolean;
  ticked: boolean;
}

export interface ImportPlan {
  items: PlanItem[];
  unchanged: number;
  /** Missing folders, parents first, each with the rows that need it. */
  newFolders: { path: string[]; rows: number[] }[];
  failures: Failure[];
  fingerprint: string;
}

/** A plan item with what saving it needs. */
export interface PlannedCase {
  item: PlanItem;
  parsed: ParsedCase;
  /** The target folder's path from the project's root, and its id if it exists. */
  path: string[];
  folderId: number | null;
  testcase?: Case;
  steps: CaseStepRow[];
}

export type CaseStepRow = CaseStep & { Step: Step };

const EXAMPLES = 3;
const EXAMPLE_LENGTH = 200;
const MAX_VALUES = 50;

/** What the matching screen shows for each column. */
export function describeColumns(sheet: ImportSheet) {
  return sheet.headers.map((header, i) => {
    const values = columnValues(sheet, i);
    const examples = values
      .slice(0, EXAMPLES)
      .map((v) => (v.length > EXAMPLE_LENGTH ? `${v.slice(0, EXAMPLE_LENGTH)}…` : v));
    return { header, examples, values: values.slice(0, MAX_VALUES), valueCount: values.length };
  });
}

export async function importProjectId(folderId: number): Promise<number> {
  const folder = await Folder.findByPk(folderId);
  if (!folder) throw new HttpError(404, { error: 'Folder not found' });
  return folder.projectId;
}

/** The project's saved matching, or null. */
export async function savedSettings(projectId: number, transaction?: Transaction): Promise<SavedSettings | null> {
  const mapping = await CaseImportMapping.findOne({ where: { projectId }, transaction });
  return (mapping?.settings as SavedSettings | undefined) ?? null;
}

const pathKey = (path: string[]) => JSON.stringify(path);

/** The project's live folders by path; of two with one path, the oldest. */
export async function projectFolders(projectId: number, transaction: Transaction) {
  const folders = await Folder.findAll({
    where: { projectId },
    attributes: ['id', 'name', 'parentFolderId'],
    order: [['id', 'ASC']],
    transaction,
  });
  const byId = new Map(folders.map((f) => [f.id, f]));
  const pathOf = new Map(folders.map((f) => [f.id, folderPath(byId, f.id)]));
  return { folders, pathOf };
}

/** Finds an existing folder below another by its names, the oldest when two share one. */
function folderFinder(folders: Folder[]) {
  const children = new Map<string, number>();
  for (const f of folders) {
    const key = `${f.parentFolderId}/${f.name}`;
    if (!children.has(key)) children.set(key, f.id);
  }
  return (from: number, names: string[]): number | null => {
    let id: number | undefined = from;
    for (const name of names) {
      id = children.get(`${id}/${name}`);
      if (id === undefined) return null;
    }
    return id;
  };
}

const realSteps = (steps: StepText[]) =>
  steps
    .map(({ step, result }) => ({ step: cleanText(step), result: cleanText(result) }))
    .filter((s) => s.step || s.result);

/** Works out what importing these cases would do. Reads only: preview and import share it. */
export async function planImport(
  transaction: Transaction,
  projectId: number,
  folderId: number,
  parsed: { cases: ParsedCase[]; failures: Failure[] },
  fileHash: string,
  settings: ImportSettings
): Promise<{ plan: ImportPlan; planned: PlannedCase[] }> {
  const { folders, pathOf } = await projectFolders(projectId, transaction);
  const importPath = pathOf.get(folderId);
  if (!importPath) throw new HttpError(404, { error: 'Folder not found' });
  const find = folderFinder(folders);

  const keys = parsed.cases.flatMap((c) => c.key ?? []);
  const existing = await Case.findAll({
    where: { externalId: keys, folderId: folders.map((f) => f.id) },
    order: [['id', 'DESC']], // so the oldest wins below, should a key ever be there twice
    transaction,
  });
  const byKey = new Map(existing.map((c) => [c.externalId, c]));
  const links = (await CaseStep.findAll({
    where: { caseId: existing.map((c) => c.id) },
    include: [Step],
    order: [
      ['stepNo', 'ASC'],
      ['id', 'ASC'],
    ],
    transaction,
  })) as CaseStepRow[];
  const stepsOf = new Map<number, CaseStepRow[]>();
  for (const link of links) stepsOf.set(link.caseId, [...(stepsOf.get(link.caseId) ?? []), link]);

  const targets = parsed.cases.map((c) => find(folderId, c.folder ?? []));
  const titles = await Case.findAll({
    where: { folderId: [...new Set(targets.flatMap((t) => t ?? []))] },
    attributes: ['id', 'title', 'folderId'],
    order: [['id', 'ASC']],
    transaction,
  });
  const titleIds = new Map<string, number[]>();
  for (const c of titles) {
    const key = `${c.folderId}/${cleanText(c.title)}`;
    titleIds.set(key, [...(titleIds.get(key) ?? []), c.id]);
  }

  const planned: PlannedCase[] = [];
  const seen: unknown[] = []; // what else the plan rests on, for the fingerprint
  const newFolders = new Map<string, { path: string[]; rows: number[] }>();
  for (const [i, c] of parsed.cases.entries()) {
    const testcase = c.key ? byKey.get(c.key) : undefined;
    const path = [...importPath, ...(c.folder ?? [])];
    const steps = testcase ? (stepsOf.get(testcase.id) ?? []) : [];
    const changes: PlanItem['changes'] = testcase
      ? changedFields(testcase, c, steps, pathOf.get(testcase.folderId) ?? [], path)
      : newFields(c, path);
    if (Object.keys(changes).length === 0) continue;

    const same = testcase ? [] : (titleIds.get(`${targets[i]}/${c.fields.title}`) ?? []);
    const item: PlanItem = {
      row: c.row,
      kind: testcase ? 'update' : 'create',
      ...(testcase && { caseId: testcase.id }),
      key: c.key,
      title: c.fields.title,
      changes,
      editedHere: Boolean(testcase?.importedAt && testcase.updatedAt > testcase.importedAt),
      sameTitle: same.length > 0,
      ticked: same.length === 0,
    };
    planned.push({ item, parsed: c, path, folderId: targets[i], testcase, steps });
    seen.push([testcase?.updatedAt.toISOString() ?? null, targets[i], same]);

    // an existing case that stays where it is needs no folder
    if (targets[i] !== null || (testcase && !changes.folder)) continue;
    for (let depth = importPath.length + 1; depth <= path.length; depth++) {
      const part = path.slice(0, depth);
      if (find(folderId, part.slice(importPath.length)) !== null) continue;
      const missing = newFolders.get(pathKey(part)) ?? { path: part, rows: [] };
      missing.rows.push(c.row);
      newFolders.set(pathKey(part), missing);
    }
  }

  const plan = {
    items: planned.map((p) => p.item),
    unchanged: parsed.cases.length - planned.length,
    newFolders: [...newFolders.values()],
    failures: parsed.failures,
  };
  const fingerprint = createHash('sha256')
    .update(canonicalJson({ fileHash, settings, folderId, plan, seen }))
    .digest('hex');
  return { plan: { ...plan, fingerprint }, planned };
}

function changedFields(testcase: Case, c: ParsedCase, links: CaseStepRow[], from: string[], to: string[]) {
  const changes: PlanItem['changes'] = {};
  for (const [field, value] of Object.entries(c.fields)) {
    const before = testcase[field as keyof ParsedCase['fields']] ?? '';
    // line endings and outer spaces are no change
    if ((typeof before === 'string' ? cleanText(before) : before) !== value)
      changes[field] = { from: before, to: value };
  }
  // by path: a case in the newer of two folders with one name is already in place
  if (c.folder && pathKey(from) !== pathKey(to)) changes.folder = { from, to };
  if (c.steps) {
    const before = realSteps(links.map((l) => l.Step));
    if (canonicalJson(before) !== canonicalJson(c.steps)) changes.steps = { from: before, to: c.steps };
  }
  return changes;
}

function newFields(c: ParsedCase, path: string[]): PlanItem['changes'] {
  const all = { ...c.fields, folder: path, ...(c.steps && { steps: c.steps }) };
  return Object.fromEntries(Object.entries(all).map(([field, to]) => [field, { from: null, to }]));
}

/** Saves the plan the person saw, minus the rows in `skip`; 409 when it is no longer what would happen. */
export async function applyImport(
  ctx: WriteContext,
  projectId: number,
  folderId: number,
  parsed: { cases: ParsedCase[]; failures: Failure[] },
  file: { name: string; hash: string; sheet: ImportSheet },
  settings: ImportSettings,
  fingerprint: string,
  skip: number[]
): Promise<{ created: number; updated: number; unchanged: number; leftOut: number }> {
  const { transaction } = ctx;
  await assertNotArchived(ctx, projectId);
  await lockForImport(transaction, projectId, parsed.cases);
  const { plan, planned } = await planImport(transaction, projectId, folderId, parsed, file.hash, settings);
  if (plan.fingerprint !== fingerprint) {
    throw new HttpError(409, { error: 'Cases changed since this preview. Preview again.' });
  }
  const unticked = new Set(skip);
  const chosen = planned.filter((p) => !unticked.has(p.item.row));
  if (chosen.length === 0) throw new HttpError(400, { error: 'Choose at least one case to import' });

  const folderIds = await createMissingFolders(ctx, projectId, folderId, plan.newFolders, unticked);
  const targetOf = (p: PlannedCase) => p.folderId ?? (folderIds.get(pathKey(p.path)) as number);
  const updates = chosen.filter((p) => p.testcase);
  for (const p of updates) await saveChanges(ctx, p);
  const moves = new Map<number, number[]>();
  for (const p of updates) {
    if (p.item.changes.folder) moves.set(targetOf(p), [...(moves.get(targetOf(p)) ?? []), (p.testcase as Case).id]);
  }
  for (const [target, caseIds] of moves) await moveCases(ctx, projectId, caseIds, target);

  const creates = chosen.filter((p) => !p.testcase);
  const created = await importCases(
    ctx,
    creates.map((p) => ({ folderId: targetOf(p), ...newCase(p.parsed) }))
  );

  // last, and one time for both, so a later edit shows as "edited here"; raw: Sequelize sets its own updatedAt
  const written = [...updates.map((p) => (p.testcase as Case).id), ...created.map((c) => c.id)];
  await sequelize.query('UPDATE cases SET "importedAt" = :now, "updatedAt" = :now WHERE id IN (:written)', {
    replacements: { now: new Date(), written },
    transaction,
  });

  await saveMapping(ctx, projectId, settings, file.sheet);
  const result = { created: created.length, updated: updates.length, unchanged: plan.unchanged };
  const leftOut = planned.filter((p) => unticked.has(p.item.row)).map(({ item }) => ({ row: item.row, key: item.key }));
  await record(ctx, {
    action: 'project.case_import',
    entityType: 'project',
    entityId: projectId,
    projectId,
    after: {
      fileName: file.name.replaceAll('\0', ''),
      sha256: file.hash,
      sheet: settings.sheet,
      folderId,
      ...result,
      leftOut,
      failures: parsed.failures,
    },
  });
  return { ...result, leftOut: leftOut.length };
}

// One import at a time per project, which keeps keys unique. Then the cases before the folders: the order a folder
// delete takes them in, so the two can't wait for each other.
export async function lockForImport(transaction: Transaction, projectId: number, cases: ParsedCase[]): Promise<void> {
  await lockProjectWrites(transaction, projectId);
  const folders = await Folder.findAll({ where: { projectId }, attributes: ['id'], transaction });
  await Case.findAll({
    where: { externalId: cases.flatMap((c) => c.key ?? []), folderId: folders.map((f) => f.id) },
    attributes: ['id'],
    order: [['id', 'ASC']],
    // not UPDATE: that would also stop a new run from pointing to these cases, see recordTogether
    lock: transaction.LOCK.NO_KEY_UPDATE,
    transaction,
  });
  await Folder.findAll({
    where: { projectId },
    attributes: ['id'],
    order: [['id', 'ASC']],
    lock: transaction.LOCK.SHARE,
    transaction,
  });
}

/** Creates the folders the ticked cases need; answers every created folder's id by path. */
async function createMissingFolders(
  ctx: WriteContext,
  projectId: number,
  importFolderId: number,
  missing: ImportPlan['newFolders'],
  unticked: Set<number>
): Promise<Map<string, number>> {
  const { folders, pathOf } = await projectFolders(projectId, ctx.transaction);
  const find = folderFinder(folders);
  const depth = (pathOf.get(importFolderId) ?? []).length;
  const ids = new Map<string, number>();
  // parents come first in the plan
  for (const { path, rows } of missing) {
    if (rows.every((row) => unticked.has(row))) continue;
    const parent = path.slice(0, -1);
    const parentId = ids.get(pathKey(parent)) ?? find(importFolderId, parent.slice(depth));
    const folder = await createFolder(ctx, projectId, path[path.length - 1], null, parentId);
    ids.set(pathKey(path), folder.id);
  }
  return ids;
}

export const templateFor = (steps: StepText[] | undefined) => (steps?.length ? 1 : 0);

/** A changed case's fields and steps; the folder is moved apart. */
async function saveChanges(ctx: WriteContext, { item, parsed, testcase, steps }: PlannedCase): Promise<void> {
  const current = testcase as Case;
  const stepChange = item.changes.steps;
  const fields: CaseFields = Object.fromEntries(
    Object.entries(item.changes).flatMap(([field, { to }]) =>
      field === 'folder' || field === 'steps' ? [] : [[field, to]]
    )
  );
  if (stepChange) fields.template = templateFor(parsed.steps);
  // the case's own values underneath, so nothing the file doesn't have is blanked
  if (Object.keys(fields).length > 0) {
    await updateCase(ctx, current.id, { ...(current.get({ plain: true }) as CaseFields), ...fields });
  }
  if (stepChange) await updateSteps(ctx, current.id, stepChanges(steps, parsed.steps ?? []));
}

/**
 * Which old step each new one goes on from, so results in open runs stay with their steps. Equal steps go together: from
 * the top, from the bottom, then wherever they moved. Between those, steps count as reworded when as many are left on
 * both sides. Anything else is new: losing a result is better than giving it to another step.
 */
export function stepChanges(before: CaseStepRow[], after: StepText[]): StepChange[] {
  const same = (old: CaseStepRow, text: StepText) =>
    cleanText(old.Step.step) === text.step && cleanText(old.Step.result) === text.result;
  const from = new Map<number, number>(); // new position to old
  const left = new Set(before.keys());
  const match = (i: number, j: number) => {
    from.set(i, j);
    left.delete(j);
  };
  const shorter = Math.min(before.length, after.length);
  let top = 0;
  while (top < shorter && same(before[top], after[top])) match(top, top++);
  for (let n = 1; n <= shorter - top && same(before[before.length - n], after[after.length - n]); n++) {
    match(after.length - n, before.length - n);
  }
  after.forEach((text, i) => {
    const moved = from.has(i) ? undefined : [...left].find((j) => same(before[j], text));
    if (moved !== undefined) match(i, moved);
  });
  for (let i = 0; i < after.length; i++) {
    if (from.has(i)) continue;
    let end = i;
    while (end < after.length && !from.has(end)) end++;
    const start = i === 0 ? 0 : (from.get(i - 1) as number) + 1;
    const stop = from.get(end) ?? before.length;
    if (stop - start === end - i && [...Array(end - i).keys()].every((n) => left.has(start + n))) {
      for (let n = 0; i + n < end; n++) match(i + n, start + n);
    }
    i = end;
  }
  const kept = after.map((text, i): StepChange => {
    const caseSteps = { stepNo: i + 1 };
    const old: CaseStepRow | undefined = before[from.get(i) ?? -1];
    if (!old) return { ...text, caseSteps, editState: 'new' };
    const unchanged = old.stepNo === i + 1 && same(old, text);
    return { id: old.stepId, ...text, caseSteps, editState: unchanged ? 'notChanged' : 'changed' };
  });
  return [...kept, ...[...left].map((j): StepChange => ({ id: before[j].stepId, editState: 'deleted' }))];
}

const newCase = ({ key, fields, steps }: ParsedCase) => ({
  fields: {
    description: '',
    preConditions: '',
    expectedResults: '',
    ...DEFAULT_CHOICES,
    ...fields,
    externalId: key,
    state: 0,
    template: templateFor(steps),
  },
  steps: steps ?? [],
});

async function saveMapping(
  ctx: WriteContext,
  projectId: number,
  used: ImportSettings,
  sheet: ImportSheet
): Promise<void> {
  const { transaction } = ctx;
  const saved = await savedSettings(projectId, transaction);
  const settings = rememberSettings(saved, used, sheet);
  if (saved && canonicalJson(saved) === canonicalJson(settings)) return;
  if (saved) await CaseImportMapping.update({ settings }, { where: { projectId }, transaction });
  else await CaseImportMapping.create({ projectId, settings }, { transaction });
  const entry = { action: 'project.import_mapping', entityType: 'project', entityId: projectId, projectId };
  await recordChanges(ctx, entry, saved ?? {}, settings);
}
