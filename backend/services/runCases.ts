import { HttpError } from '../http/errors.js';
import { Case, Folder, Member, Project, Run, RunCase } from '../models/index.js';
import type { WriteContext } from './context.js';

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

// Unknown editStates echo undefined (a JSON null), deleted entries are dropped: the legacy response.
export async function updateRunCases(
  ctx: WriteContext,
  runId: number,
  edits: RunCaseEdit[]
): Promise<(RunCase | RunCaseEdit | undefined)[]> {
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

  const results: (RunCase | RunCaseEdit | undefined)[] = [];
  for (const edit of edits) {
    const caseId = edit.caseId as number;
    const status = edit.status as number;
    if (edit.editState === 'new') {
      results.push(await RunCase.create({ runId, caseId, status }, { transaction }));
    } else if (edit.editState === 'deleted') {
      await RunCase.destroy({ where: { runId, caseId }, transaction });
    } else if (edit.editState === 'changed') {
      await RunCase.update({ status }, { where: { id: edit.id as number, runId }, transaction });
      results.push(edit);
    } else {
      results.push(edit.editState === 'notChanged' ? edit : undefined);
    }
  }
  return results;
}

export async function assignRunCases(
  ctx: WriteContext,
  runId: number,
  runCaseIds: number[],
  assigneeUserId: number | null
): Promise<RunCase[]> {
  const { transaction } = ctx;
  const run = await Run.findByPk(runId, { transaction });
  if (!run) throw new HttpError(404, { error: 'Run not found' });
  const projectId = run.projectId;

  if (assigneeUserId !== null) {
    const member = await Member.findOne({ where: { userId: assigneeUserId, projectId }, transaction });
    const project = await Project.findByPk(projectId, { transaction });
    if (!member && project?.userId !== assigneeUserId) {
      throw new HttpError(400, { error: 'assigneeUserId is not a member of this project' });
    }
  }

  const found = await RunCase.count({ where: { id: runCaseIds, runId }, transaction });
  if (found !== runCaseIds.length) {
    throw new HttpError(400, { error: 'One or more runCaseIds do not belong to this run' });
  }
  await RunCase.update({ assigneeUserId }, { where: { id: runCaseIds, runId }, transaction });
  return RunCase.findAll({ where: { id: runCaseIds }, transaction });
}
