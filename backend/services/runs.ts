import { HttpError, runLocked } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Case, Folder, Plan, PlanQuery, Run, RunCase } from '../models/index.js';
import { record, recordChanges, snapshot } from './audit.js';
import type { WriteContext } from './context.js';
import { descendantFolderIds } from './folders.js';
import { takeNumbers } from './numbers.js';
import { assignableIds } from './people.js';
import { resolveQueries } from './plans.js';

export interface RunFields {
  name?: string | null;
  /** A string column; the frontend sends the number 0 on create. */
  configurations?: string | number | null;
  description?: string | null;
  state?: number | null;
}

// Cast: legacy passes the body through to the DB (a number configurations is stored as text, a null name is a 500).
const fields = ({ name, configurations, description, state }: RunFields) => ({
  name: name as string,
  configurations: configurations as string | null,
  description,
  state,
});

const DONE = 4;

/**
 * First statement of every run write: a done (signed-off) run refuses it. FOR SHARE makes the write and a sign-off
 * (FOR UPDATE) wait for each other, so no result lands between the sign-off's frozen copy and the run turning done.
 * A missing run passes: each caller keeps its own 404.
 */
export async function assertRunOpen(ctx: WriteContext, runId: number): Promise<void> {
  const run = await Run.findByPk(runId, { transaction: ctx.transaction, lock: ctx.transaction.LOCK.SHARE });
  if (run?.state === DONE) throw runLocked();
}

/** assertRunOpen for the run of a run case (also a removed one). */
export async function assertRunCaseOpen(ctx: WriteContext, runCaseId: number): Promise<void> {
  const runCase = await RunCase.findByPk(runCaseId, { paranoid: false, transaction: ctx.transaction });
  if (runCase) await assertRunOpen(ctx, runCase.runId);
}

// done only through sign-off; closed (5) is retired
function checkState(state: RunFields['state']) {
  if (state != null && !(Number.isInteger(state) && state >= 0 && state <= 3))
    throw new HttpError(400, { error: 'state must be one of 0-3' });
}

export async function createRun(ctx: WriteContext, projectId: number, body: RunFields): Promise<Run> {
  checkState(body.state);
  const run = await Run.create({ ...fields(body), number: await takeNumbers(ctx, projectId, 'TR'), projectId }, { transaction: ctx.transaction });
  await record(ctx, { action: 'run.create', entityType: 'run', entityId: run.id, projectId, after: snapshot(run) });
  return run;
}

export async function updateRun(ctx: WriteContext, runId: number, body: RunFields): Promise<Run> {
  const { transaction } = ctx;
  // FOR UPDATE, not assertRunOpen's FOR SHARE: two edits both holding SHARE would deadlock on the update
  const run = await Run.findByPk(runId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!run) throw new HttpError(404, 'Run not found');
  if (run.state === DONE) throw runLocked();
  checkState(body.state);
  const before = snapshot(run);
  await run.update(fields(body), { transaction });
  const entry = { action: 'run.update', entityType: 'run', entityId: runId, projectId: run.projectId };
  // the stored row, not the instance: configurations is sent as a number but stored as text
  await recordChanges(ctx, entry, before, snapshot((await Run.findByPk(runId, { transaction })) as Run));
  return run;
}

export async function deleteRun(ctx: WriteContext, runId: number): Promise<void> {
  const { transaction } = ctx;
  const run = await Run.findByPk(runId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!run) throw new HttpError(404, 'Run not found');
  if (run.state === DONE) throw runLocked();
  await run.destroy({ transaction });
  const entry = { action: 'run.delete', entityType: 'run', entityId: runId, projectId: run.projectId };
  await record(ctx, { ...entry, before: snapshot(run) });
}

export type CaseSelection =
  | { kind: 'project' }
  | { kind: 'folder'; folderId: Id; subfolders: boolean }
  | { kind: 'cases'; caseIds: Id[] }
  | { kind: 'plan'; planId: Id };

export interface RunWithCasesBody {
  name: string;
  description?: string | null;
  selection: CaseSelection;
  /** 'owner': each case's owner, or nobody if they can't be assigned; a user id: that person for every case; null: nobody. */
  assign: 'owner' | Id | null;
}

/** The selection's live cases in the project, sorted by id; a folder, case or plan outside the project is a 404. */
export async function selectionCaseIds(ctx: WriteContext, projectId: number, selection: CaseSelection): Promise<number[]> {
  const { transaction } = ctx;
  if (selection.kind === 'plan') {
    const plan = await Plan.findOne({ where: { id: selection.planId, projectId }, transaction });
    if (!plan) throw new HttpError(404, { error: 'Plan not found' });
    const queries = await PlanQuery.findAll({ where: { planId: plan.id }, order: [['id', 'ASC']], transaction });
    return (await resolveQueries(projectId, queries, transaction)).map((r) => r.caseId);
  }
  const folders = await Folder.findAll({ where: { projectId }, attributes: ['id', 'parentFolderId'], transaction });
  let where: { folderId: number[]; id?: number[] } = { folderId: folders.map((f) => f.id) };
  if (selection.kind === 'folder') {
    if (!folders.some((f) => f.id === selection.folderId)) throw new HttpError(404, { error: 'Folder not found' });
    where.folderId = selection.subfolders ? descendantFolderIds(folders, [selection.folderId]) : [selection.folderId];
  } else if (selection.kind === 'cases') {
    where = { ...where, id: selection.caseIds };
  }
  const cases = await Case.findAll({ where, attributes: ['id'], order: [['id', 'ASC']], transaction });
  if (selection.kind === 'cases' && cases.length !== new Set(selection.caseIds).size) {
    throw new HttpError(404, { error: 'Case not found' });
  }
  return cases.map((c) => c.id);
}

export interface RunExtra {
  planId?: number | null;
  rerunOfRunId?: number;
  /** caseId -> assignee, or nobody if they can't be assigned; overrides body.assign. */
  assignees?: Map<number, number | null>;
}

export async function createRunWithCases(
  ctx: WriteContext, projectId: number, body: RunWithCasesBody, extra?: RunExtra
): Promise<Run> {
  const { transaction } = ctx;
  const caseIds = await selectionCaseIds(ctx, projectId, body.selection);
  if (caseIds.length === 0) throw new HttpError(400, { error: 'No cases to add' });
  if (typeof body.assign === 'number' && !(await assignableIds(ctx, projectId, [body.assign])).has(body.assign)) {
    throw new HttpError(400, { error: 'assigneeUserId is not a member of this project' });
  }
  const perCase =
    extra?.assignees ??
    (body.assign === 'owner'
      ? new Map((await Case.findAll({ where: { id: caseIds }, attributes: ['id', 'ownerUserId'], transaction }))
          .map((c) => [c.id, c.ownerUserId]))
      : null);
  // an owner or a past assignee may have left the project or been deactivated since
  const people = perCase && (await assignableIds(ctx, projectId, perCase.values()));
  const assigneeOf = (caseId: number) => {
    if (!perCase) return body.assign as number | null;
    const userId = perCase.get(caseId) ?? null;
    return userId !== null && people?.has(userId) ? userId : null;
  };
  const run = await Run.create(
    {
      name: body.name, description: body.description ?? null, configurations: '0', state: 0, projectId,
      number: await takeNumbers(ctx, projectId, 'TR'),
      planId: extra ? (extra.planId ?? null) : body.selection.kind === 'plan' ? body.selection.planId : null,
      rerunOfRunId: extra?.rerunOfRunId ?? null,
    },
    { transaction }
  );
  await record(ctx, {
    action: 'run.create', entityType: 'run', entityId: run.id, projectId,
    after: { ...snapshot(run), caseIds },
  });
  const runCases = await RunCase.bulkCreate(
    caseIds.map((caseId) => ({ runId: run.id, caseId, status: 0, assigneeUserId: assigneeOf(caseId) })),
    { transaction, returning: true }
  );
  for (const rc of runCases) {
    await record(ctx, {
      action: 'run_case.add', entityType: 'run_case', entityId: rc.id, projectId,
      after: { runId: run.id, caseId: rc.caseId, status: 0, assigneeUserId: rc.assigneeUserId },
    });
  }
  return run;
}

export interface RerunBody {
  name: string;
  /** Results to re-run, e.g. [2, 5] for failed and blocked. */
  statuses: number[];
  /** 'keep': each run case's current assignee; a user id: that person for every case; null: nobody. */
  assign: 'keep' | Id | null;
}

/** A new run with the source run's cases whose result is in statuses (cases deleted since are skipped). */
export async function createRerun(ctx: WriteContext, runId: number, body: RerunBody): Promise<Run> {
  const { transaction } = ctx;
  const source = await Run.findByPk(runId, { transaction });
  if (!source) throw new HttpError(404, { error: 'Run not found' });
  const picked = await RunCase.findAll({
    where: { runId, status: body.statuses },
    include: [{ model: Case, attributes: [], required: true }], // Case is paranoid: live cases only
    attributes: ['caseId', 'assigneeUserId'],
    order: [['caseId', 'ASC']],
    transaction,
  });
  return createRunWithCases(
    ctx,
    source.projectId,
    {
      name: body.name, description: source.description,
      selection: { kind: 'cases', caseIds: picked.map((rc) => rc.caseId) },
      assign: body.assign === 'keep' ? null : body.assign,
    },
    {
      planId: source.planId, rerunOfRunId: runId,
      assignees: body.assign === 'keep' ? new Map(picked.map((rc) => [rc.caseId, rc.assigneeUserId])) : undefined,
    }
  );
}
