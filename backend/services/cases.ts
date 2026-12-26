import {
  Op,
  QueryTypes,
  type Includeable,
  type InferAttributes,
  type InferCreationAttributes,
  type Order,
  type WhereOptions,
} from 'sequelize';
import { sequelize } from '../db.js';
import { HttpError } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { automationStatus, priorities, templates, testTypes } from '../config/enums.js';
import { Case, CaseStep, CaseTag, Folder, RunCase, Step, Tags, User } from '../models/index.js';
import { record, recordChanges, snapshot } from './audit.js';
import { descendantFolderIds } from './folders.js';
import { takeNumbers } from './numbers.js';
import { isProjectPerson } from './people.js';
import { updateSteps, type StepChange } from './steps.js';
import { updateCaseTags } from './tags.js';
import type { WriteContext } from './context.js';

export type CaseWithSteps = Case & { Steps?: (Step & { CaseStep: { stepNo: number } })[] };

/** The case columns a client may set; folderId is never taken from a body. */
export interface CaseFields {
  title?: string | null;
  state?: number | null;
  priority?: number | null;
  type?: number | null;
  automationStatus?: number | null;
  description?: string | null;
  template?: number | null;
  preConditions?: string | null;
  expectedResults?: string | null;
  ownerUserId?: number | null;
}

/** One case of an import with its steps in order. */
export interface ImportedCase {
  folderId: number;
  fields: Omit<
    InferCreationAttributes<Case>,
    'id' | 'number' | 'folderId' | 'ownerUserId' | 'externalId' | 'importedAt' | 'createdAt' | 'updatedAt' | 'deletedAt'
  > & { externalId?: string | null };
  steps: { step: string; result: string }[];
  tags?: Tags[];
}

const pick = ({
  title,
  state,
  priority,
  type,
  automationStatus,
  description,
  template,
  preConditions,
  expectedResults,
  ownerUserId,
}: CaseFields) => ({
  title,
  state,
  priority,
  type,
  automationStatus,
  description,
  template,
  preConditions,
  expectedResults,
  ownerUserId,
});

// Comma-separated integers; junk entries are dropped, as before.
const ids = (csv: string) =>
  csv
    .split(',')
    .map((v) => parseInt(v.trim(), 10))
    .filter((v) => !isNaN(v));

/** Title/description/key search; 400 over 100 characters. Returns {} for no search. */
export function searchWhere(search: string | undefined): WhereOptions<Case> {
  const term = search?.trim() ?? '';
  if (term.length > 100) throw new HttpError(400, { error: 'too long search param' });
  if (term.length < 1) return {};
  // % and _ are wildcards to Postgres, but not to the person searching
  const like = { [Op.iLike]: `%${term.replace(/[\\%_]/g, '\\$&')}%` };
  return { [Op.or]: [{ title: like }, { description: like }, { externalId: like }, ...refWhere(term)] };
}

/** The case with this ID (HC-TC-7). The letters and digits of the key are all that reaches the SQL. */
function refWhere(term: string): WhereOptions<Case>[] {
  const [, key, number] = /^([a-z][a-z0-9]{1,2})-TC-(\d{1,10})$/i.exec(term) ?? [];
  if (!key || Number(number) > 2147483647) return [];
  const folders = `(SELECT f.id FROM folders f JOIN projects p ON p.id = f."projectId" WHERE p.key = '${key.toUpperCase()}')`;
  return [{ number: Number(number), folderId: { [Op.in]: sequelize.literal(folders) } }];
}

export const tagInclude = (): Includeable => ({
  model: Tags,
  attributes: ['id', 'name'],
  through: { attributes: [] },
});

/** Cases with any of these tags. Not a filter on tagInclude: that would hide the other tags of the cases it finds. */
function tagWhere(tag: string | undefined): WhereOptions<Case> {
  const tagIds = tag ? ids(tag) : [];
  if (tagIds.length === 0) return {};
  // ids() only gives numbers, so they are safe in the SQL
  return { id: { [Op.in]: sequelize.literal(`(SELECT "caseId" FROM "caseTags" WHERE "tagId" IN (${tagIds.join(', ')}))`) } };
}

const inList = (csv: string | undefined) => {
  const values = csv ? ids(csv) : [];
  return values.length > 0 ? { [Op.in]: values } : undefined;
};

export function listCases(
  folderId: number,
  filters: { search?: string; priority?: string; type?: string; tag?: string }
): Promise<Case[]> {
  const priority = inList(filters.priority);
  const type = inList(filters.type);
  return Case.findAll({
    where: {
      folderId,
      ...searchWhere(filters.search),
      ...tagWhere(filters.tag),
      ...(priority && { priority }),
      ...(type && { type }),
    },
    include: [tagInclude()],
  });
}

/** The project's cases with their run cases in this run (and comment counts); for the run editor. */
export function listProjectCases(
  projectId: number,
  runId: number,
  filters: { search?: string; status?: string; tag?: string; assigneeUserId?: string }
): Promise<Case[]> {
  const where = searchWhere(filters.search);
  const status = inList(filters.status);
  let assignee: object | undefined;
  if (filters.assigneeUserId !== undefined) {
    const id = Number(filters.assigneeUserId);
    if (filters.assigneeUserId === 'null') assignee = { assigneeUserId: { [Op.is]: null } };
    else if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, { error: 'assigneeUserId must be a positive integer or "null"' });
    } else assignee = { assigneeUserId: id };
  }
  // a deleted case stays listed only when it is in this run, so the run's results never change after the fact
  return Case.findAll({
    paranoid: false,
    where: { [Op.and]: [where, tagWhere(filters.tag), { [Op.or]: [{ deletedAt: null }, { '$RunCases.id$': { [Op.ne]: null } }] }] },
    include: [
      { model: Folder, where: { projectId }, attributes: [], paranoid: false },
      {
        model: RunCase,
        attributes: [
          'id',
          'runId',
          'status',
          'assigneeUserId',
          'testedByUserId',
          'testedAt',
          'statusFromSteps',
          [
            sequelize.literal(
              `(SELECT COUNT(*)::int FROM "comments" WHERE "comments"."commentableType" = ${sequelize.escape('RunCase')}` +
                ' AND "comments"."commentableId" = "RunCases"."id")'
            ),
            'commentCount',
          ],
        ],
        include: [{ model: User, as: 'testedBy', attributes: ['id', 'username'] }],
        // required when filtering by status or assignee, otherwise every case is returned
        required: Boolean(status || assignee),
        where: { [Op.and]: [{ runId }, status && { status }, assignee].filter(Boolean) as WhereOptions[] },
      },
      tagInclude(),
    ],
  });
}

/** Raw query-string filters of the case table. */
export interface CaseTableFilters {
  search?: string;
  priority?: string;
  type?: string;
  tag?: string;
  owner?: string;
}

export interface LastResult {
  status: number;
  runId: number;
  runName: string;
  runCreatedAt: Date;
}

// CSV of user ids; `null` means cases with no owner.
function ownerWhere(csv: string | undefined): WhereOptions<Case> {
  if (!csv) return {};
  const values = ids(csv);
  const nobody = csv.split(',').some((v) => v.trim() === 'null');
  const either: WhereOptions<Case>[] = [];
  if (values.length > 0) either.push({ ownerUserId: { [Op.in]: values } });
  if (nobody) either.push({ ownerUserId: { [Op.is]: null } });
  return either.length > 0 ? { [Op.or]: either } : {};
}

/** Folder names from the root down to the folder; stops on a parentFolderId cycle. */
export function folderPath(
  byId: Map<number, Pick<Folder, 'id' | 'name' | 'parentFolderId'>>,
  folderId: number
): string[] {
  const path: string[] = [];
  const seen = new Set<number>();
  for (let f = byId.get(folderId); f && !seen.has(f.id); f = byId.get(f.parentFolderId ?? -1)) {
    seen.add(f.id);
    path.unshift(f.name);
  }
  return path;
}

/** SQL: each case's status in the newest live run where it has a result other than untested; `which` picks the run cases (rc). */
export const lastResultSql = (which: string) =>
  `SELECT DISTINCT ON (rc."caseId") rc."caseId", rc.status, r.id AS "runId", r.name AS "runName", r."createdAt" AS "runCreatedAt"
     FROM "runCases" rc JOIN runs r ON r.id = rc."runId"
     WHERE ${which} AND rc.status <> 0 AND rc."deletedAt" IS NULL AND r."deletedAt" IS NULL
     ORDER BY rc."caseId", r."createdAt" DESC, r.id DESC`;

async function lastResults(caseIds: number[]): Promise<Map<number, LastResult>> {
  if (caseIds.length === 0) return new Map();
  const rows = await sequelize.query<LastResult & { caseId: number }>(
    lastResultSql('rc."caseId" IN (:caseIds)'),
    { replacements: { caseIds }, type: QueryTypes.SELECT }
  );
  return new Map(rows.map(({ caseId, ...last }) => [caseId, last]));
}

/** The project's (or a folder subtree's) live cases with folder path and last result, ordered by id; `total` counts all. */
export async function listCaseTable(
  projectId: number,
  folderId: number | null,
  filters: CaseTableFilters,
  page?: { offset: number; limit: number }
): Promise<{
  cases: (Record<string, unknown> & { lastResult: LastResult | null; folderPath: string[] })[];
  total: number;
}> {
  const folders = await Folder.findAll({ where: { projectId }, attributes: ['id', 'name', 'parentFolderId'] });
  if (folderId !== null && !folders.some((f) => f.id === folderId))
    throw new HttpError(404, { error: 'Folder not found' });
  const folderIds = folderId === null ? folders.map((f) => f.id) : descendantFolderIds(folders, [folderId]);
  const priority = inList(filters.priority);
  const type = inList(filters.type);
  const where = {
    [Op.and]: [
      { folderId: folderIds },
      searchWhere(filters.search),
      ownerWhere(filters.owner),
      tagWhere(filters.tag),
      priority ? { priority } : {},
      type ? { type } : {},
    ],
  };
  const order: Order = [['id', 'ASC']];
  if (page) {
    const caseIds = (await Case.findAll({ where, attributes: ['id'], order })).map((c) => c.id);
    const wanted = caseIds.slice(page.offset, page.offset + page.limit);
    return { cases: await caseTableRows(projectId, wanted), total: caseIds.length };
  }
  const all = await Case.findAll({ where, include: tableCaseIncludes(), order });
  // shortcut: no paging in the app, every row goes to the browser; page there when a project passes ~10000 cases
  return { cases: await tableRows(folders, all), total: all.length };
}

const tableCaseIncludes = () => [
  tagInclude(),
  { model: User, as: 'owner', attributes: ['id', 'username', 'avatarPath'] },
];

async function tableRows(folders: Folder[], cases: Case[]) {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const last = await lastResults(cases.map((c) => c.id));
  return cases.map((c) => ({
    ...(c.get({ plain: true }) as Record<string, unknown>),
    id: c.id,
    folderPath: folderPath(byId, c.folderId),
    lastResult: last.get(c.id) ?? null,
  }));
}

/** Case table rows for the given live cases of the project, ordered by id, optionally narrowed by a search term. */
export async function caseTableRows(projectId: number, caseIds: number[], search?: string) {
  if (caseIds.length === 0) return [];
  const folders = await Folder.findAll({ where: { projectId }, attributes: ['id', 'name', 'parentFolderId'] });
  const cases = await Case.findAll({
    where: { [Op.and]: [{ id: caseIds, folderId: folders.map((f) => f.id) }, searchWhere(search)] },
    include: tableCaseIncludes(),
    order: [['id', 'ASC']],
  });
  return tableRows(folders, cases);
}

async function checkOwner(ctx: WriteContext, projectId: number | null, ownerUserId: number | null | undefined) {
  if (typeof ownerUserId !== 'number') return;
  if (projectId === null || !(await isProjectPerson(ctx, projectId, ownerUserId))) {
    throw new HttpError(400, { error: 'ownerUserId is not a member of this project' });
  }
}

const withSteps = (ctx: WriteContext, where: WhereOptions<Case>) =>
  Case.findAll({
    where,
    include: [{ model: Step, through: { attributes: ['stepNo'] } }],
    order: [['id', 'ASC']], // copies are numbered in this order
    transaction: ctx.transaction,
  }) as Promise<CaseWithSteps[]>;

/** The folder's project, for a case event (a deleted folder still has one). */
export async function folderProjectId(ctx: WriteContext, folderId: number): Promise<number | null> {
  const folder = await Folder.findByPk(folderId, { paranoid: false, transaction: ctx.transaction });
  return folder?.projectId ?? null;
}

/** Copy the cases, with their steps and tags, into the target folder. The key stays with the original: it is unique in a project. */
export async function copyCases(
  ctx: WriteContext,
  sources: CaseWithSteps[],
  targetFolderId: number,
  projectId: number
): Promise<void> {
  const { transaction } = ctx;
  const tagLinks = await CaseTag.findAll({ where: { caseId: sources.map((s) => s.id) }, transaction });
  if (sources.length === 0) return;
  const firstNumber = await takeNumbers(ctx, projectId, 'TC', sources.length);
  for (const [i, source] of sources.entries()) {
    const { Steps, ...fields } = source.get({ plain: true }) as CaseWithSteps;
    const newCase = await Case.create(
      {
        ...fields,
        id: undefined,
        number: firstNumber + i,
        externalId: undefined,
        importedAt: undefined,
        createdAt: undefined,
        updatedAt: undefined,
        folderId: targetFolderId,
      },
      { transaction }
    );
    const entry = { action: 'case.clone', entityType: 'case', entityId: newCase.id, projectId };
    await record(ctx, { ...entry, after: { ...snapshot(newCase), sourceCaseId: source.id } });
    const tagIds = tagLinks.filter((l) => l.caseId === source.id).map((l) => l.tagId);
    await CaseTag.bulkCreate(
      tagIds.map((tagId) => ({ caseId: newCase.id, tagId })),
      { transaction }
    );
    if (!Steps?.length) continue;
    const newSteps = await Step.bulkCreate(
      Steps.map((s) => ({ step: s.step, result: s.result })),
      { transaction }
    );
    await CaseStep.bulkCreate(
      newSteps.map((step, n) => ({ caseId: newCase.id, stepId: step.id, stepNo: Steps[n].CaseStep.stepNo })),
      { transaction }
    );
  }
}

export const copyFolderCases = async (ctx: WriteContext, folderId: number, targetFolderId: number, projectId: number) =>
  copyCases(ctx, await withSteps(ctx, { folderId }), targetFolderId, projectId);

export async function createCase(ctx: WriteContext, folderId: number, fields: CaseFields): Promise<Case> {
  const projectId = await folderProjectId(ctx, folderId);
  const ownerUserId = fields.ownerUserId === undefined ? ctx.actor.id : fields.ownerUserId;
  await checkOwner(ctx, projectId, ownerUserId);
  if (projectId === null) throw new HttpError(404, 'Folder not found');
  const number = await takeNumbers(ctx, projectId, 'TC');
  // cast: the controller has refused null/undefined required fields
  const testcase = await Case.create({ ...pick(fields), number, ownerUserId, folderId } as InferCreationAttributes<Case>, {
    transaction: ctx.transaction,
  });
  await record(ctx, {
    action: 'case.create',
    entityType: 'case',
    entityId: testcase.id,
    projectId,
    after: snapshot(testcase),
  });
  return testcase;
}

/** The case, or a 404 when it is missing or deleted: writes go through here. */
export async function liveCase(ctx: WriteContext, caseId: number): Promise<Case> {
  const testcase = await Case.findByPk(caseId, { transaction: ctx.transaction });
  if (!testcase) throw new HttpError(404, 'Case not found');
  return testcase;
}

export async function updateCase(ctx: WriteContext, caseId: number, fields: CaseFields): Promise<Case> {
  const { transaction } = ctx;
  const testcase = await Case.findByPk(caseId, { transaction });
  if (!testcase) throw new HttpError(404, 'Case not found');
  const before = snapshot(testcase);
  const projectId = await folderProjectId(ctx, testcase.folderId);
  // only a new owner is checked: a case whose owner has left the project can still be saved
  if (fields.ownerUserId !== testcase.ownerUserId) await checkOwner(ctx, projectId, fields.ownerUserId);
  // cast: legacy passes null through to the DB (500 on a NOT NULL column), not a 400
  await testcase.update(pick(fields) as Partial<InferAttributes<Case>>, { transaction });
  await recordChanges(
    ctx,
    { action: 'case.update', entityType: 'case', entityId: caseId, projectId },
    before,
    snapshot(testcase)
  );
  return testcase;
}

/** Marks the case as changed, so an editor holding an older updatedAt gets the conflict answer. */
export async function touchCase(ctx: WriteContext, caseId: number | number[]): Promise<void> {
  // raw: Sequelize skips an update whose only value is updatedAt
  await sequelize.query('UPDATE cases SET "updatedAt" = :now WHERE id IN (:caseId)', {
    replacements: { now: new Date(), caseId },
    transaction: ctx.transaction,
  });
}

export interface CaseSave {
  fields: CaseFields;
  steps: StepChange[];
  tagIds: Id[];
  /** The updatedAt the editor loaded, as an ISO string. */
  expectedUpdatedAt: string;
}

/** Saves the editor's fields, steps and tags in one transaction, refusing it when the case changed since it was loaded. */
export async function saveCaseFull(ctx: WriteContext, caseId: number, body: CaseSave): Promise<void> {
  const { transaction } = ctx;
  // not UPDATE: a run being started holds the history's lock while it points to its cases, a deadlock
  const testcase = await Case.findByPk(caseId, { lock: transaction.LOCK.NO_KEY_UPDATE, transaction });
  if (!testcase) throw new HttpError(404, 'Case not found');
  if (testcase.updatedAt.toISOString() !== body.expectedUpdatedAt) {
    throw new HttpError(409, { error: 'This case was changed by someone else. Reload it to see their changes.' });
  }
  await updateCase(ctx, caseId, body.fields);
  await updateSteps(ctx, caseId, body.steps);
  await updateCaseTags(ctx, caseId, body.tagIds);
  await touchCase(ctx, caseId);
}

const projectFolderIds = async (ctx: WriteContext, projectId: number) =>
  (await Folder.findAll({ where: { projectId }, attributes: ['id'], transaction: ctx.transaction })).map((f) => f.id);

/** Delete the listed cases that belong to the project; others are ignored. */
export async function deleteCases(ctx: WriteContext, projectId: number, caseIds: unknown[]): Promise<void> {
  const { transaction } = ctx;
  const folderId = await projectFolderIds(ctx, projectId);
  const cases = await Case.findAll({
    where: { id: caseIds as number[], folderId },
    order: [['id', 'ASC']],
    transaction,
  });
  await Case.destroy({ where: { id: cases.map((c) => c.id) }, transaction });
  for (const c of cases) {
    await record(ctx, { action: 'case.delete', entityType: 'case', entityId: c.id, projectId, before: snapshot(c) });
  }
}

/** One bulk edit; an absent key means unchanged. */
export interface BulkChanges {
  ownerUserId?: number | null;
  priority?: number;
  type?: number;
  automationStatus?: number;
  template?: number;
  addTagIds?: number[];
  removeTagIds?: number[];
}

export interface BulkDiff {
  caseId: number;
  title: string;
  changes: Record<string, { from: unknown; to: unknown }>;
}

const BULK_ENUMS = { priority: priorities, type: testTypes, automationStatus, template: templates } as const;

/** Applies one edit to every listed case, all or nothing; answers each changed case's diff. */
export async function bulkEditCases(
  ctx: WriteContext,
  projectId: number,
  caseIds: number[],
  changes: BulkChanges
): Promise<BulkDiff[]> {
  const { transaction } = ctx;
  const fields: Partial<Record<keyof typeof BULK_ENUMS | 'ownerUserId', number | null>> = {};
  for (const [key, labels] of Object.entries(BULK_ENUMS) as [keyof typeof BULK_ENUMS, readonly string[]][]) {
    const value = changes[key];
    if (value === undefined) continue;
    if (!Number.isInteger(value) || value < 0 || value >= labels.length)
      throw new HttpError(400, { error: `${key} is not a valid value` });
    fields[key] = value;
  }
  if (changes.ownerUserId !== undefined) {
    await checkOwner(ctx, projectId, changes.ownerUserId);
    fields.ownerUserId = changes.ownerUserId;
  }
  const add = [...new Set(changes.addTagIds ?? [])];
  const remove = new Set(changes.removeTagIds ?? []);
  const named = [...new Set([...add, ...remove])];
  if (named.length > 0) {
    const found = await Tags.count({ where: { id: named, projectId }, transaction });
    if (found !== named.length) throw new HttpError(400, { error: 'Some tags not found' });
  }

  const unique = [...new Set(caseIds)];
  const folderId = await projectFolderIds(ctx, projectId);
  const cases = await Case.findAll({
    where: { id: unique, folderId },
    order: [['id', 'ASC']],
    // not UPDATE: that would also stop a new run from pointing to these cases, see recordTogether
    lock: transaction.LOCK.NO_KEY_UPDATE,
    transaction,
  });
  if (cases.length !== unique.length) throw new HttpError(404, { error: 'Some cases not found' });
  const links = await CaseTag.findAll({ where: { caseId: unique }, transaction });

  const diffs: BulkDiff[] = [];
  const fieldIds: number[] = [];
  const tagIds: number[] = [];
  const newLinks: { caseId: number; tagId: number }[] = [];
  for (const c of cases) {
    const diff: BulkDiff['changes'] = {};
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const [key, to] of Object.entries(fields) as [keyof typeof fields, number | null][]) {
      if (c[key] === to) continue;
      diff[key] = { from: c[key], to };
      before[key] = c[key];
      after[key] = to;
    }
    if (Object.keys(diff).length > 0) fieldIds.push(c.id);
    const tagsBefore = links
      .filter((l) => l.caseId === c.id)
      .map((l) => l.tagId)
      .sort((a, b) => a - b);
    const tagsAfter = [...new Set([...tagsBefore, ...add])].filter((id) => !remove.has(id)).sort((a, b) => a - b);
    const tagsChanged = tagsBefore.join() !== tagsAfter.join();
    if (tagsChanged) {
      if (tagsAfter.length > 5) throw new HttpError(400, { error: 'Maximum of 5 tags allowed' });
      diff.tags = { from: tagsBefore, to: tagsAfter };
      before.tagIds = tagsBefore;
      after.tagIds = tagsAfter;
      tagIds.push(c.id);
      newLinks.push(...tagsAfter.filter((id) => !tagsBefore.includes(id)).map((tagId) => ({ caseId: c.id, tagId })));
    }
    if (Object.keys(diff).length === 0) continue;

    const entry = { action: 'case.update', entityType: 'case', entityId: c.id, projectId };
    await record(ctx, { ...entry, before, after: { ...after, bulk: true } });
    diffs.push({ caseId: c.id, title: c.title, changes: diff });
  }

  if (fieldIds.length > 0) {
    // a case that already has one of the values gets the same value again; cast: the enum checks above keep these in
    // range, ownerUserId may be null
    await Case.update(fields as Partial<InferAttributes<Case>>, { where: { id: fieldIds }, transaction });
  }
  if (tagIds.length > 0) {
    await CaseTag.bulkCreate(newLinks, { transaction });
    await CaseTag.destroy({ where: { caseId: tagIds, tagId: [...remove] }, transaction });
    await touchCase(ctx, tagIds);
  }
  return diffs;
}

// The target folder and every case must be in the query project (PR #3).
async function sameProject(ctx: WriteContext, projectId: number, targetFolderId: number) {
  const folderIds = await projectFolderIds(ctx, projectId);
  if (!folderIds.includes(targetFolderId)) throw new HttpError(404, { error: 'Target folder not found' });
  return folderIds;
}

export async function moveCases(
  ctx: WriteContext,
  projectId: number,
  caseIds: number[],
  targetFolderId: number
): Promise<void> {
  const { transaction } = ctx;
  const folderId = await sameProject(ctx, projectId, targetFolderId);
  const cases = await Case.findAll({ where: { id: caseIds, folderId }, order: [['id', 'ASC']], transaction });
  if (cases.length !== caseIds.length) throw new HttpError(404, { error: 'Some cases not found' });
  await Case.update({ folderId: targetFolderId }, { where: { id: caseIds, folderId }, transaction });
  for (const c of cases.filter((x) => x.folderId !== targetFolderId)) {
    const entry = { action: 'case.move', entityType: 'case', entityId: c.id, projectId };
    await record(ctx, { ...entry, before: { folderId: c.folderId }, after: { folderId: targetFolderId } });
  }
}

export async function cloneCases(
  ctx: WriteContext,
  projectId: number,
  caseIds: number[],
  targetFolderId: number
): Promise<void> {
  const folderId = await sameProject(ctx, projectId, targetFolderId);
  const sources = await withSteps(ctx, { id: caseIds, folderId });
  if (sources.length !== caseIds.length) throw new HttpError(404, { error: 'Some cases not found' });
  await copyCases(ctx, sources, targetFolderId, projectId);
}

/** Creates the cases with their steps and tags, each in its folder; all folders are in one project. The caller owns them. */
export async function importCases(
  ctx: WriteContext,
  rows: ImportedCase[],
  action: 'case.import' | 'case.create' = 'case.import'
): Promise<Case[]> {
  if (rows.length === 0) return [];
  const { transaction } = ctx;
  const projectId = (await folderProjectId(ctx, rows[0].folderId)) as number;
  const firstNumber = await takeNumbers(ctx, projectId, 'TC', rows.length);
  const created = await Case.bulkCreate(
    rows.map((r, i) => ({ ...r.fields, number: firstNumber + i, folderId: r.folderId, ownerUserId: ctx.actor.id })),
    { transaction }
  );
  const steps = rows.flatMap((row, i) => row.steps.map((s, n) => ({ ...s, caseId: created[i].id, stepNo: n + 1 })));
  const newSteps = await Step.bulkCreate(
    steps.map(({ step, result }) => ({ step, result })),
    { transaction }
  );
  await CaseStep.bulkCreate(
    steps.map(({ caseId, stepNo }, i) => ({ caseId, stepNo, stepId: newSteps[i].id })),
    { transaction }
  );
  await CaseTag.bulkCreate(
    rows.flatMap((row, i) => (row.tags ?? []).map((t) => ({ caseId: created[i].id, tagId: t.id }))),
    { transaction }
  );
  for (const [i, row] of rows.entries()) {
    const tags = row.tags && { tags: row.tags.map(({ id, name }) => ({ id, name })).sort((a, b) => a.id - b.id) };
    const entry = { action, entityType: 'case', entityId: created[i].id, projectId };
    await record(ctx, { ...entry, after: { ...snapshot(created[i]), steps: row.steps, ...tags } });
  }
  return created;
}
