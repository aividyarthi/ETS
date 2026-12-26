import { Textarea, Button, Tooltip, Avatar } from '@heroui/react';
import { Plus, Trash } from 'lucide-react';
import WritingHints from '@/components/WritingHints';
import { CaseMessages, StepType } from '@/types/case';
import { stepHints } from '@/utils/caseHints';
import { useSettled } from '@/utils/useSettled';

type Props = {
  isDisabled: boolean;
  steps: StepType[];
  onStepUpdate: (stepId: number, step: StepType) => void;
  onStepPlus: (newStepNo: number) => void;
  onStepDelete: (stepId: number) => void;
  messages: CaseMessages;
};

export default function StepsEditor({ isDisabled, steps, onStepUpdate, onStepPlus, onStepDelete, messages }: Props) {
  // sort steps by junction table's column
  const sortedSteps = steps.slice().sort((a, b) => {
    const stepNoA = a.caseSteps.stepNo;
    const stepNoB = b.caseSteps.stepNo;
    return stepNoA - stepNoB;
  });

  // filter steps
  const filteredSteps = sortedSteps.filter((entry) => entry.editState !== 'deleted');

  return (
    <>
      {filteredSteps.map((step) => (
        <StepRow
          key={step.uid ?? step.id} // a new step gets another id when saved; the same row keeps the focus
          step={step}
          isDisabled={isDisabled}
          onStepUpdate={onStepUpdate}
          onStepPlus={onStepPlus}
          onStepDelete={onStepDelete}
          messages={messages}
        />
      ))}
    </>
  );
}

function StepRow({
  step,
  isDisabled,
  onStepUpdate,
  onStepPlus,
  onStepDelete,
  messages,
}: Omit<Props, 'steps'> & { step: StepType }) {
  const { settled, onFocus, onBlur } = useSettled(stepHints(step.step, step.result));
  const hints = isDisabled ? { step: [], result: [] } : settled;

  return (
    <div data-step-row className="flex items-center my-1" onFocus={onFocus} onBlur={onBlur}>
      <Avatar className="me-2" size="sm" name={step.caseSteps.stepNo.toString()} />
      <div className="grow flex gap-2">
        <div className="w-1/2">
          <Textarea
            size="sm"
            variant="bordered"
            isReadOnly={isDisabled}
            label={messages.detailsOfTheStep}
            description={hints.step.length > 0 && <WritingHints hints={hints.step} messages={messages} />}
            value={step.step}
            onValueChange={(changeValue) => {
              onStepUpdate(step.id, { ...step, step: changeValue });
            }}
          />
        </div>
        <div className="w-1/2">
          <Textarea
            size="sm"
            variant="bordered"
            isReadOnly={isDisabled}
            label={messages.expectedResult}
            description={hints.result.length > 0 && <WritingHints hints={hints.result} messages={messages} />}
            value={step.result}
            onValueChange={(changeValue) => {
              onStepUpdate(step.id, { ...step, result: changeValue });
            }}
          />
        </div>
      </div>
      <div className="flex flex-col">
        <Tooltip content={messages.deleteThisStep} placement="left">
          <Button
            isIconOnly
            size="sm"
            isDisabled={isDisabled}
            className="bg-transparent rounded-full"
            onPress={(e) => {
              // or the focus is lost with the row, and the arrow keys switch cases
              const row = e.target.closest('[data-step-row]');
              const next = row?.nextElementSibling ?? row?.previousElementSibling;
              next?.querySelector('button')?.focus();
              onStepDelete(step.id);
            }}
          >
            <Trash size={16} />
          </Button>
        </Tooltip>
        <Tooltip content={messages.insertStep} placement="left">
          <Button
            isIconOnly
            isDisabled={isDisabled}
            size="sm"
            className="bg-transparent rounded-full"
            onPress={() => onStepPlus(step.caseSteps.stepNo + 1)}
          >
            <Plus size={16} />
          </Button>
        </Tooltip>
      </div>
    </div>
  );
}
