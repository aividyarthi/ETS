import { HttpError } from '../http/errors.js';
import { CaseStep, Comment, Run, RunCase, RunCaseStep, Step, User } from '../models/index.js';
import { record } from './audit.js';
import { withUser } from './comments.js';
import type { WriteContext } from './context.js';
import { testedFields } from './runCases.js';
import { assertRunCaseOpen } from './runs.js';

export interface RunCaseStepView {
  id: number;
  stepId: number;
  stepNo: number;
  stepText: string | null;
  expectedText: string | null;
  status: number;
  testedByUserId: number | null;
  testedAt: Date | null;
  testedBy: { id: number; username: string } | null;
  /** The step is no longer on the case; its copied text and result stay. */
  removed: boolean;
  comments: Comment[];
}

/** The case result step results suggest: any failed, else blocked, else retest; all passed/skipped; else Untested. */
export function caseResultFromSteps(s: number[]): number {
  if (s.includes(2)) return 2;
  if (s.includes(5)) return 5;
  if (s.includes(3)) return 3;
  if (s.length > 0 && s.every((x) => x === 1 || x === 4)) return s.includes(1) ? 1 : 4;
  return 0;
}

type CaseStepWithStep = CaseStep & { Step: Step };
const currentSteps = async (caseId: number, transaction?: WriteContext['transaction']) =>
  (await CaseStep.findAll({ where: { caseId }, include: [Step], transaction })) as CaseStepWithStep[];

// The run case (locked, so concurrent step results work the case result out one at a time) and the step it names.
async function load(ctx: WriteContext, runCaseId: number, stepId: number) {
  const { transaction } = ctx;
  const runCase = await RunCase.findByPk(runCaseId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!runCase) throw new HttpError(404, { error: 'Run case not found' });
  const steps = await currentSteps(runCase.caseId, transaction);
  const caseStep = steps.find((s) => s.stepId === stepId);
  if (!caseStep) throw new HttpError(404, { error: 'Step not found' });
  const run = (await Run.findByPk(runCase.runId, { paranoid: false, transaction })) as Run;
  const row = await RunCaseStep.findOne({ where: { runCaseId, stepId }, transaction });
  return { runCase, steps, caseStep, projectId: run.projectId, row };
}

const copied = (cs: CaseStepWithStep) => ({ stepNo: cs.stepNo, stepText: cs.Step.step, expectedText: cs.Step.result });

const stepEvent = (ctx: WriteContext, action: string, projectId: number, rc: RunCase, before: object | null, after: object) =>
  record(ctx, {
    action, entityType: 'run_case', entityId: rc.id, projectId,
    before: before as Record<string, unknown> | null, after: after as Record<string, unknown>,
  });

async function views(rows: RunCaseStep[], caseId: number, transaction?: WriteContext['transaction']): Promise<RunCaseStepView[]> {
  const onCase = new Set((await currentSteps(caseId, transaction)).map((s) => s.stepId));
  const comments = rows.length
    ? await Comment.findAll({
        where: { commentableType: 'RunCaseStep', commentableId: rows.map((r) => r.id) },
        include: withUser,
        order: [['createdAt', 'ASC'], ['id', 'ASC']],
        transaction,
      })
    : [];
  const users = await User.findAll({
    where: { id: rows.flatMap((r) => (r.testedByUserId ? [r.testedByUserId] : [])) },
    attributes: ['id', 'username'],
    transaction,
  });
  return rows.map((r) => {
    const user = users.find((u) => u.id === r.testedByUserId);
    return {
      id: r.id, stepId: r.stepId, stepNo: r.stepNo, stepText: r.stepText, expectedText: r.expectedText,
      status: r.status, testedByUserId: r.testedByUserId, testedAt: r.testedAt,
      testedBy: user ? { id: user.id, username: user.username } : null,
      removed: !onCase.has(r.stepId),
      comments: comments.filter((c) => c.commentableId === r.id),
    };
  });
}

/** Every live step row of the run case, in step order. */
export async function listSteps(runCaseId: number): Promise<RunCaseStepView[]> {
  const runCase = await RunCase.findByPk(runCaseId);
  if (!runCase) throw new HttpError(404, { error: 'Run case not found' });
  const rows = await RunCaseStep.findAll({ where: { runCaseId }, order: [['stepNo', 'ASC'], ['id', 'ASC']] });
  return views(rows, runCase.caseId);
}

/** The step's row, created as Untested with copied text if it has none yet (before its first comment). */
export async function ensureStep(ctx: WriteContext, runCaseId: number, stepId: number): Promise<RunCaseStepView> {
  // a step comment on a done run reads the row its sign-off created; only making a row is a write
  const hasRow = async () => (await RunCaseStep.count({ where: { runCaseId, stepId }, transaction: ctx.transaction })) > 0;
  if (!(await hasRow())) {
    try {
      await assertRunCaseOpen(ctx, runCaseId);
    } catch (err) {
      // that check waits for a sign-off in progress, which makes the row
      if (!(await hasRow())) throw err;
    }
  }
  const { runCase, caseStep, projectId, row } = await load(ctx, runCaseId, stepId);
  let step = row;
  if (!step) {
    step = await RunCaseStep.create({ runCaseId, stepId, ...copied(caseStep) }, { transaction: ctx.transaction });
    await stepEvent(ctx, 'run_case_step.create', projectId, runCase, null, { stepId, stepNo: step.stepNo, status: 0 });
  }
  return (await views([step], runCase.caseId, ctx.transaction))[0];
}

/**
 * Set one step's result (audited even when unchanged). A case that is Untested or was filled in from steps is
 * worked out again from its current steps; a result set by hand stays.
 */
export async function setStepResult(
  ctx: WriteContext,
  runCaseId: number,
  stepId: number,
  status: number
): Promise<{ step: RunCaseStepView; runCase: RunCase }> {
  await assertRunCaseOpen(ctx, runCaseId);
  const { transaction } = ctx;
  const { runCase, steps, caseStep, projectId, row } = await load(ctx, runCaseId, stepId);
  const tested = testedFields(ctx, status);
  const before = { stepId, status: row?.status ?? 0 };
  const values = { ...copied(caseStep), status, ...tested };
  const step = row
    ? await row.update(values, { transaction })
    : await RunCaseStep.create({ runCaseId, stepId, ...values }, { transaction });
  await stepEvent(ctx, 'run_case_step.status_change', projectId, runCase, before, {
    stepId, stepNo: step.stepNo, status, testedByUserId: tested.testedByUserId,
  });

  if (runCase.status === 0 || runCase.statusFromSteps) {
    const rows = await RunCaseStep.findAll({ where: { runCaseId }, transaction });
    const result = caseResultFromSteps(steps.map((s) => rows.find((r) => r.stepId === s.stepId)?.status ?? 0));
    // only a change moves who and when, so Tested by names whoever changed the case result
    if (result !== runCase.status) {
      const caseBefore = { status: runCase.status, testedByUserId: runCase.testedByUserId };
      const caseTested = testedFields(ctx, result);
      await runCase.update({ status: result, statusFromSteps: true, ...caseTested }, { transaction });
      await record(ctx, {
        action: 'run_case.status_change', entityType: 'run_case', entityId: runCase.id, projectId, before: caseBefore,
        after: { status: result, testedByUserId: caseTested.testedByUserId, runId: runCase.runId, caseId: runCase.caseId, fromSteps: true },
      });
    }
  }
  return { step: (await views([step], runCase.caseId, transaction))[0], runCase };
}
