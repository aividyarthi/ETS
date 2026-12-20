import { HttpError } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { CaseStep, Step } from '../models/index.js';
import { liveCase } from './cases.js';
import type { WriteContext } from './context.js';

export interface StepChange {
  id?: Id | null;
  step?: string;
  result?: string;
  editState: 'new' | 'changed' | 'deleted' | 'notChanged';
  caseSteps?: { stepNo: number };
}

/** Applies the editor's step list to a case; deleted steps are left out of the result, the rest keep their order. */
export async function updateSteps(
  ctx: WriteContext,
  caseId: number,
  steps: StepChange[]
): Promise<(Step | StepChange)[]> {
  const { transaction } = ctx;
  await liveCase(ctx, caseId);
  const existingIds = steps.filter((s) => s.editState === 'deleted' || s.editState === 'changed').map((s) => s.id);
  const owned = await CaseStep.count({ where: { caseId, stepId: existingIds as number[] }, transaction });
  if (owned !== new Set(existingIds).size) throw new HttpError(404, 'Step not found');

  const results: (Step | StepChange)[] = [];
  for (const step of steps) {
    if (step.editState === 'new') {
      const created = await Step.create({ step: step.step as string, result: step.result as string }, { transaction });
      await CaseStep.create({ caseId, stepId: created.id, stepNo: step.caseSteps?.stepNo as number }, { transaction });
      results.push(created);
    } else if (step.editState === 'deleted') {
      await CaseStep.destroy({ where: { stepId: step.id as number }, transaction });
      await Step.destroy({ where: { id: step.id as number }, transaction });
    } else if (step.editState === 'changed') {
      await Step.update({ step: step.step, result: step.result }, { where: { id: step.id as number }, transaction });
      await CaseStep.update(
        { stepNo: step.caseSteps?.stepNo as number },
        { where: { stepId: step.id as number }, transaction }
      );
      results.push(step);
    } else {
      results.push(step);
    }
  }
  return results;
}
