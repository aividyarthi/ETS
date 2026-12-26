import type { CaseType, StepType } from '@/types/case';

const FIELDS = [
  'title',
  'state',
  'priority',
  'type',
  'automationStatus',
  'description',
  'template',
  'preConditions',
  'expectedResults',
  'ownerUserId',
] as const;

const pick = (from: CaseType, fields: readonly (typeof FIELDS)[number][]): Partial<CaseType> =>
  Object.fromEntries(fields.map((field) => [field, from[field]]));

/** The fields a save of the case sends. */
export const sentFields = (testCase: CaseType) => pick(testCase, FIELDS);

const stepNo = (step: StepType) => step.caseSteps.stepNo;

/** The saved steps with the changes made since `sent` on top, marked as the next save needs them. */
function keepTypedSteps(sent: StepType[], now: StepType[], saved: StepType[]): StepType[] {
  let lastId = Math.max(0, ...[...now, ...saved].map((step) => step.id));
  const steps = now.flatMap((step): StepType[] => {
    const before = sent.find(({ id }) => id === step.id);
    if (before?.editState === 'deleted') return [];
    // a new step has its real id only now; its place tells which one it is
    const after = saved.find((s) => (before?.editState === 'new' ? stepNo(s) === stepNo(before) : s.id === step.id));
    // added since; its made-up id may belong to a saved step by now
    if (!before || !after) return [{ ...step, id: ++lastId, editState: 'new' }];
    const isSame = step.step === before.step && step.result === before.result && stepNo(step) === stepNo(before);
    const editState = step.editState === 'deleted' ? 'deleted' : isSame ? 'notChanged' : 'changed';
    return [{ ...after, ...(isSame ? {} : pickStep(step)), uid: step.uid, editState }];
  });
  // new when it was sent and removed since: the server has it, so the next save must delete it
  const removed = sent.filter((step) => step.editState === 'new' && !now.some(({ id }) => id === step.id));
  const toDelete = removed.flatMap((step) => saved.filter((s) => stepNo(s) === stepNo(step)));
  return [...steps, ...toDelete.map((step) => ({ ...step, editState: 'deleted' as const }))];
}
const pickStep = ({ step, result, caseSteps }: StepType) => ({ step, result, caseSteps });

/** The answer to a save, with what was typed since it was sent on top: that is still unsaved. */
export function keepTyped(sent: CaseType, now: CaseType, saved: CaseType): { testCase: CaseType; isTyped: boolean } {
  const typed = FIELDS.filter((field) => now[field] !== sent[field]);
  const Steps = keepTypedSteps(sent.Steps ?? [], now.Steps ?? [], saved.Steps ?? []);
  return {
    // files are saved on their own, so the screen knows best
    testCase: { ...saved, ...pick(now, typed), Steps, Attachments: now.Attachments },
    isTyped: typed.length > 0 || Steps.some((step) => step.editState !== 'notChanged'),
  };
}
