import { Op, type Includeable, type InferAttributes, type InferCreationAttributes, type WhereOptions } from 'sequelize';
import { sequelize } from '../db.js';
import { HttpError } from '../http/errors.js';
import { Case, CaseStep, Folder, RunCase, Step, Tags } from '../models/index.js';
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
}

/** One case of an Excel import with its steps in order. */
export interface ImportedCase {
  fields: Omit<InferCreationAttributes<Case>, 'id' | 'folderId' | 'createdAt' | 'updatedAt' | 'deletedAt'>;
  steps: { step: string; result: string }[];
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
});

// Comma-separated integers; junk entries are dropped, as before.
const ids = (csv: string) =>
  csv
    .split(',')
    .map((v) => parseInt(v.trim(), 10))
    .filter((v) => !isNaN(v));

/** Title/description search; 400 over 100 characters. Returns {} for no search. */
export function searchWhere(search: string | undefined): WhereOptions<Case> {
  const term = search?.trim() ?? '';
  if (term.length > 100) throw new HttpError(400, { error: 'too long search param' });
  if (term.length < 1) return {};
  return { [Op.or]: [{ title: { [Op.iLike]: `%${term}%` } }, { description: { [Op.iLike]: `%${term}%` } }] };
}

export function tagInclude(tag: string | undefined): Includeable {
  const tagIds = tag ? ids(tag) : [];
  return {
    model: Tags,
    attributes: ['id', 'name'],
    through: { attributes: [] },
    ...(tagIds.length > 0 && { where: { id: { [Op.in]: tagIds } }, required: true }),
  };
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
    where: { folderId, ...searchWhere(filters.search), ...(priority && { priority }), ...(type && { type }) },
    include: [tagInclude(filters.tag)],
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
    where: { [Op.and]: [where, { [Op.or]: [{ deletedAt: null }, { '$RunCases.id$': { [Op.ne]: null } }] }] },
    include: [
      { model: Folder, where: { projectId }, attributes: [], paranoid: false },
      {
        model: RunCase,
        attributes: [
          'id',
          'runId',
          'status',
          'assigneeUserId',
          [
            sequelize.literal(
              `(SELECT COUNT(*)::int FROM "comments" WHERE "comments"."commentableType" = ${sequelize.escape('RunCase')}` +
                ' AND "comments"."commentableId" = "RunCases"."id")'
            ),
            'commentCount',
          ],
        ],
        // required when filtering by status or assignee, otherwise every case is returned
        required: Boolean(status || assignee),
        where: { [Op.and]: [{ runId }, status && { status }, assignee].filter(Boolean) as WhereOptions[] },
      },
      tagInclude(filters.tag),
    ],
  });
}

const withSteps = (ctx: WriteContext, where: WhereOptions<Case>) =>
  Case.findAll({
    where,
    include: [{ model: Step, through: { attributes: ['stepNo'] } }],
    transaction: ctx.transaction,
  }) as Promise<CaseWithSteps[]>;

/** Copy the cases, with their steps, into the target folder. */
export async function copyCases(ctx: WriteContext, sources: CaseWithSteps[], targetFolderId: number): Promise<void> {
  const { transaction } = ctx;
  for (const source of sources) {
    const { Steps, ...fields } = source.get({ plain: true }) as CaseWithSteps;
    const newCase = await Case.create(
      { ...fields, id: undefined, createdAt: undefined, updatedAt: undefined, folderId: targetFolderId },
      { transaction }
    );
    if (!Steps?.length) continue;
    const newSteps = await Step.bulkCreate(
      Steps.map((s) => ({ step: s.step, result: s.result })),
      { transaction }
    );
    await CaseStep.bulkCreate(
      newSteps.map((step, i) => ({ caseId: newCase.id, stepId: step.id, stepNo: Steps[i].CaseStep.stepNo })),
      { transaction }
    );
  }
}

export const copyFolderCases = async (ctx: WriteContext, folderId: number, targetFolderId: number) =>
  copyCases(ctx, await withSteps(ctx, { folderId }), targetFolderId);

export async function createCase(ctx: WriteContext, folderId: number, fields: CaseFields): Promise<Case> {
  // cast: the controller has refused null/undefined required fields
  return Case.create({ ...pick(fields), folderId } as InferCreationAttributes<Case>, {
    transaction: ctx.transaction,
  });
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
  // cast: legacy passes null through to the DB (500 on a NOT NULL column), not a 400
  await testcase.update(pick(fields) as Partial<InferAttributes<Case>>, { transaction });
  return testcase;
}

const projectFolderIds = async (ctx: WriteContext, projectId: number) =>
  (await Folder.findAll({ where: { projectId }, attributes: ['id'], transaction: ctx.transaction })).map((f) => f.id);

/** Delete the listed cases that belong to the project; others are ignored. */
export async function deleteCases(ctx: WriteContext, projectId: number, caseIds: unknown[]): Promise<void> {
  const folderId = await projectFolderIds(ctx, projectId);
  await Case.destroy({ where: { id: caseIds as number[], folderId }, transaction: ctx.transaction });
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
  const found = await Case.count({ where: { id: caseIds, folderId }, transaction });
  if (found !== caseIds.length) throw new HttpError(404, { error: 'Some cases not found' });
  await Case.update({ folderId: targetFolderId }, { where: { id: caseIds, folderId }, transaction });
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
  await copyCases(ctx, sources, targetFolderId);
}

export async function importCases(ctx: WriteContext, folderId: number, rows: ImportedCase[]): Promise<Case[]> {
  const { transaction } = ctx;
  const created = await Case.bulkCreate(
    rows.map((r) => ({ ...r.fields, folderId })),
    { transaction }
  );
  for (const [i, row] of rows.entries()) {
    for (const [n, { step, result }] of row.steps.entries()) {
      const newStep = await Step.create({ step, result }, { transaction });
      await CaseStep.create({ caseId: created[i].id, stepId: newStep.id, stepNo: n + 1 }, { transaction });
    }
  }
  return created;
}
