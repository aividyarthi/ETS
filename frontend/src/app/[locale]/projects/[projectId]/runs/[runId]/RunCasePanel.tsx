'use client';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, Chip, Tab, Tabs, Tooltip, addToast } from '@heroui/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useItemRef } from '../../ProjectKeyProvider';
import { ensureStep, fetchRunCaseSteps, setRunCaseResults, setStepResult } from '../runsControl';
import AssigneePicker from './AssigneePicker';
import ResultButtons from './ResultButtons';
import StepResults from './StepResults';
import RunCaseAttachments from './RunCaseAttachments';
import Comments from '@/components/Comments';
import History from '@/components/History';
import TestCasePriority from '@/components/TestCasePriority';
import { Link, NextUiLinkClasses } from '@/src/i18n/routing';
import { templates, testRunCaseStatus, testTypes } from '@/config/selection';
import { TokenContext } from '@/utils/TokenProvider';
import { fetchCase } from '@/utils/caseControl';
import { logError } from '@/utils/errorHandler';
import type { CaseType, RunCaseType, StepType } from '@/types/case';
import type { FrozenCaseType, RunCaseStepView, RunMessages } from '@/types/run';
import type { TestRunCaseStatusMessages } from '@/types/status';
import type { PriorityMessages } from '@/types/priority';
import type { TestTypeMessages } from '@/types/testType';
import type { CommentMessages } from '@/types/comment';
import type { AttachmentMessages } from '@/types/attachment';
import type { HistoryMessages } from '@/types/audit';
import type { MemberType } from '@/types/user';

const JUMP_KEY = 'emts.run.jumpToNext';
const TABS = ['comments', 'attachments', 'history'];

type Props = {
  projectId: string;
  runId: string;
  caseId: number;
  runCase: RunCaseType;
  /** The run is signed off: results, assignee and attachments are read-only. */
  locked: boolean;
  /** The case as it was signed off; shown instead of the live case while locked. */
  frozenCase?: FrozenCaseType;
  /** First tab to show (?tab=), e.g. from an old case link. */
  initialTab: string | null;
  members: MemberType[];
  locale: string;
  hasPrev: boolean;
  hasNext: boolean;
  onResult: (runCase: RunCaseType) => void;
  /** A change was refused: shows why (the given text unless the run was signed off) and reloads the run. */
  onSaveFailed: (what: string, error: unknown, description?: string) => void;
  onAssign: (userId: number | null) => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  messages: RunMessages;
  testRunCaseStatusMessages: TestRunCaseStatusMessages;
  priorityMessages: PriorityMessages;
  testTypeMessages: TestTypeMessages;
  commentMessages: CommentMessages;
  attachmentMessages: AttachmentMessages;
  historyMessages: HistoryMessages;
};

export default function RunCasePanel({
  projectId,
  runId,
  caseId,
  runCase,
  locked,
  frozenCase,
  initialTab,
  members,
  locale,
  hasPrev,
  hasNext,
  onResult,
  onSaveFailed,
  onAssign,
  onPrev,
  onNext,
  onClose,
  messages,
  testRunCaseStatusMessages,
  priorityMessages,
  testTypeMessages,
  commentMessages,
  attachmentMessages,
  historyMessages,
}: Props) {
  const context = useContext(TokenContext);
  const itemRef = useItemRef();
  const jwt = context.token.access_token;
  const isReporter = context.isProjectReporter(Number(projectId));
  const isManager = context.isProjectManager(Number(projectId));
  const [testCase, setTestCase] = useState<CaseType | null>(null);
  const [views, setViews] = useState<RunCaseStepView[]>([]);
  // new after every result, assignee or step comment saved here
  const saved = useMemo(() => [runCase, views], [runCase, views]);
  const [selectedStepId, setSelectedStepId] = useState<number | null>(null);
  const [tab, setTab] = useState(initialTab && TABS.includes(initialTab) ? initialTab : 'comments');
  const [jumpToNext, setJumpToNext] = useState(false);

  useEffect(() => setJumpToNext(localStorage.getItem(JUMP_KEY) === '1'), []);

  const failed = useCallback(
    (what: string, error: unknown) => {
      logError(what, error);
      addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
    },
    [context.toastMessages.actionFailed]
  );

  const loadViews = useCallback(async () => {
    try {
      setViews(await fetchRunCaseSteps(jwt, runCase.id));
    } catch (error: unknown) {
      failed('Error fetching step results', error);
    }
  }, [jwt, runCase.id, failed]);

  useEffect(() => {
    if (!context.isSignedIn()) return;
    setTestCase(null);
    setSelectedStepId(null);
    fetchCase(jwt, caseId)
      .then((data: CaseType) => {
        data.Steps?.sort((a: StepType, b: StepType) => a.caseSteps.stepNo - b.caseSteps.stepNo);
        setTestCase(data);
      })
      .catch((error: unknown) => failed('Error fetching case', error));
    loadViews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId, runCase.id, jwt]);

  const saveCaseResult = async (status: number) => {
    try {
      const [row]: RunCaseType[] = await setRunCaseResults(jwt, Number(runId), [runCase.id], status);
      onResult(row);
      if (jumpToNext && hasNext) onNext();
    } catch (error: unknown) {
      onSaveFailed('Error saving result', error);
    }
  };

  const saveStepResult = async (stepId: number, status: number) => {
    try {
      const { step, runCase: row } = await setStepResult(jwt, runCase.id, stepId, status);
      setViews((current) => [...current.filter((v) => v.id !== step.id), step]);
      onResult(row);
    } catch (error: unknown) {
      onSaveFailed('Error saving step result', error);
    }
  };

  // the step list reloads after the comment is saved (onCommentsChanged): reloading it here would make the
  // step's Comments fetch before the new comment exists
  const ensure = async (stepId: number) => (await ensureStep(jwt, runCase.id, stepId)).id;

  const setJump = (on: boolean) => {
    setJumpToNext(on);
    localStorage.setItem(JUMP_KEY, on ? '1' : '0');
  };

  const statusText = (status: number) => testRunCaseStatusMessages[testRunCaseStatus[status].uid];
  // locked: the frozen copy over the live case (which still gives the folder link and deleted label)
  const frozenStepIds = new Set(frozenCase?.steps.filter((s) => !s.removed).map((s) => s.stepId));
  const shownCase: CaseType | null = !locked
    ? testCase
    : testCase && frozenCase
      ? {
          ...testCase,
          title: frozenCase.title,
          description: frozenCase.description ?? '',
          preConditions: frozenCase.preConditions ?? '',
          expectedResults: frozenCase.expectedResults ?? '',
          priority: frozenCase.priority,
          type: frozenCase.type,
          template: frozenCase.template,
          Steps: frozenCase.steps
            .filter((s) => !s.removed)
            .map(
              (s) =>
                ({
                  id: s.stepId,
                  step: s.step ?? '',
                  result: s.expected ?? '',
                  caseSteps: { stepNo: s.stepNo },
                }) as StepType
            ),
        }
      : null;
  const shownViews = locked ? views.map((v) => ({ ...v, removed: !frozenStepIds.has(v.stepId) })) : views;
  const steps = shownCase?.Steps ?? [];
  const isStepCase = !!shownCase && templates[shownCase.template]?.uid !== 'text';
  // the first current step with the case's result explains it
  const because = (() => {
    if (!runCase.statusFromSteps || runCase.status === 0) return null;
    const step = steps.find((s) => shownViews.find((v) => v.stepId === s.id)?.status === runCase.status);
    if (!step) return null;
    const result = statusText(runCase.status);
    return messages.setFromSteps
      .replace('{result}', result)
      .replace('{step}', String(step.caseSteps.stepNo))
      .replace('{stepResult}', result.toLowerCase());
  })();
  const stepComments = views
    .filter((v) => v.comments.length > 0)
    .sort((a, b) => a.stepNo - b.stepNo)
    .flatMap((v) => v.comments.map((c) => ({ ...c, stepNo: v.stepNo })));

  return (
    <div className="p-4" data-testid="run-case-panel">
      <div className="flex items-start gap-2">
        <div className="grow min-w-0">
          {shownCase && (
            <Link
              href={`/projects/${projectId}/folders/${shownCase.folderId}/cases/${shownCase.id}`}
              locale={locale}
              className={`${NextUiLinkClasses} font-semibold`}
            >
              {itemRef('TC', shownCase.number)} {shownCase.title}
            </Link>
          )}
          {frozenCase && locked && (
            <Chip size="sm" color="success" variant="flat" className="ms-2">
              {messages.asSignedOff}
            </Chip>
          )}
          {shownCase?.deletedAt && (
            <Chip size="sm" className="ms-2">
              {messages.caseDeleted}
            </Chip>
          )}
        </div>
        <Tooltip content={messages.previousCase}>
          <Button
            isIconOnly
            size="sm"
            variant="light"
            aria-label={messages.previousCase}
            isDisabled={!hasPrev}
            onPress={onPrev}
          >
            <ChevronLeft size={16} />
          </Button>
        </Tooltip>
        <Tooltip content={messages.nextCase}>
          <Button
            isIconOnly
            size="sm"
            variant="light"
            aria-label={messages.nextCase}
            isDisabled={!hasNext}
            onPress={onNext}
          >
            <ChevronRight size={16} />
          </Button>
        </Tooltip>
        <Tooltip content={messages.closePanel}>
          <Button isIconOnly size="sm" variant="light" aria-label={messages.closePanel} onPress={onClose}>
            <X size={16} />
          </Button>
        </Tooltip>
      </div>

      {shownCase && (
        <>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-default-500">
            {shownCase.externalId && (
              <span>
                {messages.key}: {shownCase.externalId}
              </span>
            )}
            <TestCasePriority priorityValue={shownCase.priority} priorityMessages={priorityMessages} />
            <span>{testTypeMessages[testTypes[shownCase.type].uid]}</span>
            <span className="flex items-center gap-1">
              {messages.assignee}:
              <AssigneePicker
                isAvatarOnly={false}
                assigneeUserId={runCase.assigneeUserId}
                members={members}
                isDisabled={!isManager || locked}
                unassignedLabel={messages.unassigned}
                searchPlaceholder={messages.searchAssignee}
                onAssign={onAssign}
              />
            </span>
          </div>
          {shownCase.description && <p className="mt-3 whitespace-pre-wrap">{shownCase.description}</p>}
          {shownCase.preConditions && (
            <>
              <p className="font-semibold mt-3">{messages.preconditions}</p>
              <p className="whitespace-pre-wrap">{shownCase.preConditions}</p>
            </>
          )}
          {shownCase.expectedResults && (
            <>
              <p className="font-semibold mt-3">{messages.expectedResult}</p>
              <p className="whitespace-pre-wrap">{shownCase.expectedResults}</p>
            </>
          )}
          {isStepCase && (
            <StepResults
              projectId={projectId}
              steps={steps}
              views={shownViews}
              selectedStepId={selectedStepId}
              isDisabled={!isReporter || locked}
              onSelect={(id) => setSelectedStepId(id === selectedStepId ? null : id)}
              onResult={saveStepResult}
              onEnsure={ensure}
              onCommentsChanged={loadViews}
              messages={messages}
              commentMessages={commentMessages}
              testRunCaseStatusMessages={testRunCaseStatusMessages}
            />
          )}
        </>
      )}

      <p className="font-semibold mt-4 mb-2">{messages.caseResult}</p>
      <div data-testid="case-result">
        <ResultButtons
          size="md"
          value={runCase.status}
          labels={testRunCaseStatusMessages}
          moreLabel={messages.moreResults}
          isDisabled={!isReporter || locked}
          onChange={saveCaseResult}
        />
      </div>
      {because && (
        <p className="text-sm mt-2 rounded-small bg-warning-50 p-2" data-testid="result-from-steps">
          {because}
        </p>
      )}
      <Checkbox className="mt-2" size="sm" isSelected={jumpToNext} onValueChange={setJump}>
        {messages.jumpToNext}
      </Checkbox>

      <Tabs
        className="mt-4"
        size="sm"
        aria-label="Run case"
        selectedKey={tab}
        onSelectionChange={(key) => setTab(String(key))}
      >
        <Tab key="comments" title={messages.comments}>
          <Comments
            projectId={projectId}
            commentableType="RunCase"
            commentableId={runCase.id}
            messages={commentMessages}
          />
          {stepComments.length > 0 && (
            <div className="mt-6 space-y-3" data-testid="step-comments">
              {stepComments.map((c) => (
                <div key={c.id} className="rounded-lg border border-divider bg-content1 p-3 text-sm">
                  <div className="flex items-center gap-2 mb-1">
                    <Chip size="sm" variant="flat">
                      {messages.stepN.replace('{step}', String(c.stepNo))}
                    </Chip>
                    <span className="font-semibold">{c.User?.username}</span>
                    <span className="text-xs text-default-500">{new Date(c.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="whitespace-pre-wrap">{c.content}</p>
                </div>
              ))}
            </div>
          )}
        </Tab>
        <Tab key="attachments" title={messages.attachments}>
          <RunCaseAttachments
            onSaveFailed={onSaveFailed}
            projectId={projectId}
            runCaseId={runCase.id}
            locked={locked}
            messages={attachmentMessages}
          />
        </Tab>
        <Tab key="history" title={messages.history}>
          <History entityType="run_case" entityId={runCase.id} messages={historyMessages} refreshKey={saved} />
        </Tab>
      </Tabs>
    </div>
  );
}
