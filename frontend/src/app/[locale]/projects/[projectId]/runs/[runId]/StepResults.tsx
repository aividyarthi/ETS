'use client';
import RunCaseStatus from './RunCaseStatus';
import ResultButtons from './ResultButtons';
import Comments from '@/components/Comments';
import { testRunCaseStatus } from '@/config/selection';
import type { StepType } from '@/types/case';
import type { RunCaseStepView, RunMessages } from '@/types/run';
import type { TestRunCaseStatusMessages } from '@/types/status';
import type { CommentMessages } from '@/types/comment';

type Props = {
  projectId: string;
  /** The case's current steps, in order. */
  steps: StepType[];
  /** The run case's step rows (results and comment holders). */
  views: RunCaseStepView[];
  selectedStepId: number | null;
  isDisabled: boolean;
  onSelect: (stepId: number) => void;
  onResult: (stepId: number, status: number) => void;
  onEnsure: (stepId: number) => Promise<number>;
  onCommentsChanged: () => void;
  messages: RunMessages;
  commentMessages: CommentMessages;
  testRunCaseStatusMessages: TestRunCaseStatusMessages;
};

export default function StepResults({
  projectId,
  steps,
  views,
  selectedStepId,
  isDisabled,
  onSelect,
  onResult,
  onEnsure,
  onCommentsChanged,
  messages,
  commentMessages,
  testRunCaseStatusMessages,
}: Props) {
  const statusLabel = (status: number) => (
    <span className="flex items-center gap-1 text-sm shrink-0">
      <RunCaseStatus uid={testRunCaseStatus[status].uid} />
      {testRunCaseStatusMessages[testRunCaseStatus[status].uid]}
    </span>
  );
  const removed = views.filter((v) => v.removed);

  return (
    <div>
      <p className="font-semibold mt-4">{messages.steps}</p>
      <p className="text-xs text-default-500 mb-2">{messages.clickStepHint}</p>
      {steps.map((step) => {
        const view = views.find((v) => v.stepId === step.id);
        const isSelected = selectedStepId === step.id;
        return (
          <div
            key={step.id}
            className={`rounded-lg border border-divider bg-content1 p-2 mb-2 ${isSelected ? 'border-primary!' : ''}`}
            data-testid={`run-step-${step.caseSteps.stepNo}`}
          >
            <button
              type="button"
              className="flex w-full items-start gap-2 text-start"
              onClick={() => onSelect(step.id)}
            >
              <span className="font-semibold w-5 shrink-0">{step.caseSteps.stepNo}</span>
              <span className="grow whitespace-pre-wrap">
                {step.step}
                <span className="block text-xs text-default-500">
                  {messages.expectedResult}: {step.result}
                </span>
              </span>
              {statusLabel(view?.status ?? 0)}
            </button>
            {isSelected && (
              <div className="mt-2 ps-7">
                <ResultButtons
                  size="sm"
                  value={view?.status ?? 0}
                  labels={testRunCaseStatusMessages}
                  moreLabel={messages.moreResults}
                  isDisabled={isDisabled}
                  onChange={(status) => onResult(step.id, status)}
                />
                {view?.testedBy && (
                  <p className="text-xs text-default-500 mt-1">
                    {messages.testedBy}: {view.testedBy.username}
                    {view.testedAt && ` · ${new Date(view.testedAt).toLocaleString()}`}
                  </p>
                )}
                <div className="mt-2">
                  <Comments
                    key={step.id}
                    projectId={projectId}
                    commentableType="RunCaseStep"
                    commentableId={view?.id}
                    ensureId={() => onEnsure(step.id)}
                    onChanged={onCommentsChanged}
                    messages={commentMessages}
                  />
                </div>
              </div>
            )}
          </div>
        );
      })}

      {removed.length > 0 && (
        <div data-testid="removed-steps">
          <p className="font-semibold mt-4 mb-2">{messages.removedFromCase}</p>
          {removed.map((view) => (
            <div
              key={view.id}
              className="flex items-start gap-2 rounded-lg border border-divider bg-content1 border-dashed p-2 mb-2 text-default-500"
            >
              <span className="font-semibold w-5 shrink-0">{view.stepNo}</span>
              <span className="grow whitespace-pre-wrap">
                {view.stepText}
                <span className="block text-xs">
                  {messages.expectedResult}: {view.expectedText}
                </span>
              </span>
              {statusLabel(view.status)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
