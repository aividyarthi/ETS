import { createHash } from 'crypto';
import type { Transaction } from 'sequelize';
import { HttpError } from '../http/errors.js';
import { Case, CaseImportMapping, CaseStep, Folder, Step } from '../models/index.js';
import { canonicalJson } from './audit.js';
import { folderPath } from './cases.js';
import { cleanText, type ImportSheet } from './importFile.js';
import { columnValues, type ImportSettings } from './importMatch.js';
import type { Failure, ParsedCase } from './importRows.js';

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

type CaseStepRow = CaseStep & { Step: Step };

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
export async function savedSettings(projectId: number, transaction?: Transaction): Promise<ImportSettings | null> {
  const mapping = await CaseImportMapping.findOne({ where: { projectId }, transaction });
  return (mapping?.settings as ImportSettings | undefined) ?? null;
}

const pathKey = (path: string[]) => JSON.stringify(path);

/** The project's live folders by path; of two with one path, the oldest. */
async function projectFolders(projectId: number, transaction: Transaction) {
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
