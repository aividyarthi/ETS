import { HttpError } from '../http/errors.js';
import { Case, Folder, Run, RunCase, RunCaseStep } from '../models/index.js';
import { assignableIds } from './people.js';
import { assertRunOpen } from './runs.js';
import { record, snapshot } from './audit.js';
import type { WriteContext } from './context.js';

/** The run case's project, for events recorded on it (a deleted run or run case still has one). */
export async function runCaseProjectId(ctx: WriteContext, runCaseId: number): Promise<number | null> {
  const runCase = await RunCase.findByPk(runCaseId, { paranoid: false, transaction: ctx.transaction });
  const run = runCase && (await Run.findByPk(runCase.runId, { paranoid: false, transaction: ctx.transaction }));
  return run?.projectId ?? null;
}

/** One entry of runsControl.updateRunCases; changed and notChanged entries are echoed back as sent. */
export interface RunCaseEdit {
  id?: number;
  runId?: number;
  caseId?: number;
  status?: number;
  editState?: string;
  assigneeUserId?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

// Who and when follow the result: set to the caller and now, or cleared for Untested.
export const testedFields = (ctx: WriteContext, status: number) =>
  status === 0
    ? { testedByUserId: null, testedAt: null }
    : { testedByUserId: ctx.actor.id, testedAt: new Date() };

// Untested clears the step results too; the rows stay so their comments do.
async function resetSteps(ctx: WriteContext, runCaseId: number, projectId: number): Promise<void> {
  const { transaction } = ctx;
  const steps = await RunCaseStep.findAll({ where: { runCaseId }, order: [['stepNo', 'ASC'], ['id', 'ASC']], transaction });
  for (const step of steps.filter((s) => s.status !== 0)) {
    const before = { stepId: step.stepId, status: step.status };
    await step.update({ status: 0, ...testedFields(ctx, 0) }, { transaction });
    await record(ctx, {
      action: 'run_case_step.status_change', entityType: 'run_case', entityId: runCaseId, projectId,
      before, after: { stepId: step.stepId, stepNo: step.stepNo, status: 0, testedByUserId: null },
    });
  }
}

// Unknown editStates echo undefined (a JSON null), deleted entries are dropped: the legacy response.
export async function updateRunCases(
  ctx: WriteContext,
  runId: number,
  edits: RunCaseEdit[]
): Promise<(RunCase | RunCaseEdit | undefined)[]> {
  await assertRunOpen(ctx, runId);
  const { transaction } = ctx;
  const changedIds = edits.filter((e) => e.editState === 'changed').map((e) => e.id as number);
  const newCaseIds = edits.filter((e) => e.editState === 'new').map((e) => e.caseId as number);
  const run = await Run.findByPk(runId, { transaction });
  if (!run) throw new HttpError(404, 'Run not found');
  // Run cases must belong to this run and new cases to its project (PR #3).
  const folders = await Folder.findAll({ where: { projectId: run.projectId }, attributes: ['id'], transaction });
  const ownedRunCases = await RunCase.count({ where: { runId, id: changedIds }, transaction });
  const ownedCases = await Case.count({
    where: { id: newCaseIds, folderId: folders.map((f) => f.id) },
    transaction,
  });
  if (ownedRunCases !== new Set(changedIds).size || ownedCases !== new Set(newCaseIds).size) {
    throw new HttpError(404, 'Run case not found');
  }

  const { projectId } = run;
  const event = (action: string, rc: RunCase, before: object | null, after: object | null) =>
    record(ctx, {
      action, entityType: 'run_case', entityId: rc.id, projectId,
      before: before as Record<string, unknown> | null, after: after as Record<string, unknown> | null,
    });
  const results: (RunCase | RunCaseEdit | undefined)[] = [];
  for (const edit of edits) {
    const caseId = edit.caseId as number;
    const status = edit.status as number;
    if (edit.editState === 'new') {
      const created = await RunCase.create({ runId, caseId, status, ...testedFields(ctx, status) }, { transaction });
      await event('run_case.add', created, null, { runId, caseId, status: created.status });
      results.push(created);
    } else if (edit.editState === 'deleted') {
      const removed = await RunCase.findAll({ where: { runId, caseId }, transaction });
      await RunCase.destroy({ where: { runId, caseId }, transaction });
      for (const rc of removed) await event('run_case.remove', rc, snapshot(rc), null);
    } else if (edit.editState === 'changed') {
      const current = await RunCase.findOne({ where: { id: edit.id as number, runId }, transaction });
      if (current && current.status !== status) {
        const tested = testedFields(ctx, status);
        const before = { status: current.status, testedByUserId: current.testedByUserId };
        await current.update({ status, statusFromSteps: false, ...tested }, { transaction });
        const after = { status, testedByUserId: tested.testedByUserId, runId, caseId: current.caseId };
        await event('run_case.status_change', current, before, after);
        if (status === 0) await resetSteps(ctx, current.id, projectId);
      }
      results.push(edit);
    } else {
      results.push(edit.editState === 'notChanged' ? edit : undefined);
    }
  }
  return results;
}

/** Set one result on many run cases. Every id is audited, also when the result is unchanged (a second tester confirming it). */
export async function setRunCaseResults(
  ctx: WriteContext,
  runId: number,
  runCaseIds: number[],
  status: number
): Promise<RunCase[]> {
  await assertRunOpen(ctx, runId);
  const { transaction } = ctx;
  const run = await Run.findByPk(runId, { transaction });
  if (!run) throw new HttpError(404, { error: 'Run not found' });
  const ids = [...new Set(runCaseIds)];
  const runCases = await RunCase.findAll({ where: { id: ids, runId }, order: [['id', 'ASC']], transaction });
  if (runCases.length !== ids.length) throw new HttpError(404, { error: 'Run case not found' });
  const tested = testedFields(ctx, status);
  for (const rc of runCases) {
    const before = { status: rc.status, testedByUserId: rc.testedByUserId };
    await rc.update({ status, statusFromSteps: false, ...tested }, { transaction });
    await record(ctx, {
      action: 'run_case.status_change', entityType: 'run_case', entityId: rc.id, projectId: run.projectId,
      before, after: { status, testedByUserId: tested.testedByUserId, runId, caseId: rc.caseId },
    });
    if (status === 0) await resetSteps(ctx, rc.id, run.projectId);
  }
  return runCases;
}

export async function assignRunCases(
  ctx: WriteContext,
  runId: number,
  runCaseIds: number[],
  assigneeUserId: number | null
): Promise<RunCase[]> {
  await assertRunOpen(ctx, runId);
  const { transaction } = ctx;
  const run = await Run.findByPk(runId, { transaction });
  if (!run) throw new HttpError(404, { error: 'Run not found' });
  const projectId = run.projectId;

  if (assigneeUserId !== null) {
    if (!(await assignableIds(ctx, projectId, [assigneeUserId])).has(assigneeUserId)) {
      throw new HttpError(400, { error: 'assigneeUserId is not a member of this project' });
    }
  }

  const found = await RunCase.count({ where: { id: runCaseIds, runId }, transaction });
  if (found !== runCaseIds.length) {
    throw new HttpError(400, { error: 'One or more runCaseIds do not belong to this run' });
  }
  const previous = await RunCase.findAll({ where: { id: runCaseIds, runId }, order: [['id', 'ASC']], transaction });
  await RunCase.update({ assigneeUserId }, { where: { id: runCaseIds, runId }, transaction });
  for (const rc of previous.filter((x) => x.assigneeUserId !== assigneeUserId)) {
    await record(ctx, {
      action: 'run_case.assign', entityType: 'run_case', entityId: rc.id, projectId,
      before: { assigneeUserId: rc.assigneeUserId }, after: { assigneeUserId, runId, caseId: rc.caseId },
    });
  }
  return RunCase.findAll({ where: { id: runCaseIds }, transaction });
}
