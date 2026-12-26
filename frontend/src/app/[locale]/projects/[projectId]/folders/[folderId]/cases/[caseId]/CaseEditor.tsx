'use client';
import { useState, useEffect, useContext, useCallback, useRef, ChangeEvent, DragEvent } from 'react';
import { Input, Textarea, Select, SelectItem, Button, Chip, Tooltip, addToast, Badge, Tab, Tabs } from '@heroui/react';
import { Save, Plus, Circle, ChevronUp, ChevronDown, X, Maximize2, Minimize2 } from 'lucide-react';
import { useItemRef } from '../../../../ProjectKeyProvider';
import { fetchProjectMembersForRun } from '../../../../runs/runsControl';
import { CaseNavContext } from '../CasesLayoutClient';
import CaseStepsEditor from './CaseStepsEditor';
import { fetchCreateAttachments, fetchDeleteAttachment } from './attachmentControl';
import CaseTagsEditor from './CaseTagsEditor';
import { MemberType } from '@/types/user';
import UserAvatar from '@/components/UserAvatar';
import WritingHints from '@/components/WritingHints';
import { findUser } from '@/utils/usersControl';
import AttachmentsEditor from '@/components/AttachmentsEditor';
import History from '@/components/History';
import SectionCard from '@/components/SectionCard';
import type { HistoryMessages } from '@/types/audit';
import { fetchDownloadAttachment } from '@/utils/attachmentDownload';
import { fetchCase, saveCaseFull } from '@/utils/caseControl';
import { keepTyped, sentFields } from '@/utils/keepTyped';
import {
  automationStatus as automationStatuses,
  isTooLong,
  priorities,
  testTypes,
  templates,
} from '@/config/selection';
import { TokenContext } from '@/utils/TokenProvider';
import { useFormGuard } from '@/utils/formGuard';
import { expectedHints } from '@/utils/caseHints';
import { useSettled } from '@/utils/useSettled';
import { CaseType, AttachmentType, CaseMessages, StepType } from '@/types/case';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { logError } from '@/utils/errorHandler';

const defaultTestCase = {
  id: 0,
  number: 0,
  title: '',
  state: 0,
  priority: 0,
  type: 0,
  automationStatus: 0,
  description: '',
  template: 0,
  preConditions: '',
  expectedResults: '',
  folderId: 0,
  ownerUserId: null,
  Steps: [],
  Attachments: [],
  isIncluded: false,
  runStatus: 0,
  Tags: [],
};

type Props = {
  projectId: string;
  caseId: string;
  messages: CaseMessages;
  testTypeMessages: TestTypeMessages;
  priorityMessages: PriorityMessages;
  historyMessages: HistoryMessages;
  locale: string;
};

export default function CaseEditor({
  projectId,
  caseId,
  messages,
  testTypeMessages,
  priorityMessages,
  historyMessages,
}: Props) {
  const tokenContext = useContext(TokenContext);
  const itemRef = useItemRef();
  const [testCase, setTestCase] = useState<CaseType>(defaultTestCase);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [idCounter, setIdCounter] = useState<number>(0);
  const [isDirty, setIsDirty] = useState(false);
  const [selectedTags, setSelectedTags] = useState<{ id: number; name: string }[]>([]);

  // what is on the screen when the answer to a save arrives
  const latest = useRef({ testCase, selectedTags });
  latest.current = { testCase, selectedTags };

  const nav = useContext(CaseNavContext);
  const [people, setPeople] = useState<{ id: number; username: string; avatarPath: string | null }[]>([]);
  useFormGuard(isDirty, messages.areYouSureLeave);
  // a deleted case is evidence: shown read-only, every write to it answers 404
  const isDeleted = Boolean(testCase.deletedAt);
  const canEdit = tokenContext.isProjectDeveloper(Number(projectId)) && !isDeleted;

  const isStepCase = templates[testCase.template].uid === 'step';
  const expected = useSettled(expectedHints(testCase.expectedResults));
  // id 0 is a case still loading
  const showExpectedHints = canEdit && testCase.id !== 0 && expected.settled.length > 0;

  const automationLabels = [
    messages.automated,
    messages.automationNotRequired,
    messages.cannotBeAutomated,
    messages.obsolete,
  ];

  const edit = (part: Partial<CaseType>) => {
    setTestCase({ ...testCase, ...part });
    setIsDirty(true);
  };

  const onPlusClick = async (newStepNo: number) => {
    if (!testCase.Steps) {
      return;
    }
    setIsDirty(true);
    const nextId = idCounter + 1;
    const newStep: StepType = {
      // hypothetical ID
      id: nextId,
      step: '',
      result: '',
      createdAt: new Date(),
      updatedAt: new Date(),
      caseSteps: {
        stepNo: newStepNo,
      },
      uid: `uid${nextId}`,
      editState: 'new',
    };

    const updatedSteps = testCase.Steps.map((step) => {
      if (step.caseSteps.stepNo >= newStepNo) {
        return {
          ...step,
          editState: step.editState === 'notChanged' ? 'changed' : step.editState,
          caseSteps: {
            ...step.caseSteps,
            stepNo: step.caseSteps.stepNo + 1,
          },
        };
      }
      return step;
    });

    updatedSteps.push(newStep);

    setTestCase({
      ...testCase,
      Steps: updatedSteps,
    });
    setIdCounter(nextId);
  };

  const onDeleteClick = async (stepId: number) => {
    setIsDirty(true);
    if (!testCase.Steps) {
      return;
    }
    // find deletedStep's stepNo

    const deletedStep = testCase.Steps.find((step) => step.id === stepId);
    if (!deletedStep) {
      return;
    }
    const deletedStepNo = deletedStep.caseSteps.stepNo;

    // a step the server never had is just dropped: asked to delete it, the save would fail
    const kept = testCase.Steps.filter((step) => step !== deletedStep || step.editState !== 'new');
    const updatedSteps = kept.map((step) => {
      if (step === deletedStep) return { ...step, editState: 'deleted' as const };
      if (step.caseSteps.stepNo > deletedStepNo) {
        return {
          ...step,
          editState: step.editState === 'notChanged' ? 'changed' : step.editState,
          caseSteps: {
            ...step.caseSteps,
            stepNo: step.caseSteps.stepNo - 1,
          },
        };
      }
      return step;
    });

    setTestCase({
      ...testCase,
      Steps: updatedSteps,
    });
  };

  const handleDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    if (event.dataTransfer) {
      const filesArray = Array.from(event.dataTransfer.files);
      handleFetchCreateAttachments(Number(caseId), filesArray);
    }
  };

  const handleInput = (event: ChangeEvent) => {
    if (event.target) {
      const input = event.target as HTMLInputElement;
      if (input.files) {
        const filesArray = Array.from(input.files);
        handleFetchCreateAttachments(Number(caseId), filesArray);
      }
    }
  };

  const handleFetchCreateAttachments = async (caseId: number, files: File[]) => {
    let newAttachments;
    try {
      newAttachments = await fetchCreateAttachments(tokenContext.token.access_token, caseId, files);
    } catch (error: unknown) {
      logError('Error uploading attachments', error);
      addToast({ title: 'Error', color: 'danger', description: tokenContext.toastMessages.actionFailed });
      return;
    }

    if (newAttachments) {
      const newAttachmentsWithJoinTable = [];
      newAttachments.forEach((attachment: AttachmentType) => {
        attachment.caseAttachments = {
          createdAt: new Date(),
          updatedAt: new Date(),
          caseId: 0,
          attachmentId: attachment.id,
        };
        newAttachmentsWithJoinTable.push(attachment);
      });
      // `now`: text typed during the upload stays
      setTestCase((now) => ({ ...now, Attachments: [...(now.Attachments ?? []), ...newAttachments] }));
    }
  };

  const onAttachmentDelete = async (attachmentId: number) => {
    try {
      await fetchDeleteAttachment(tokenContext.token.access_token, attachmentId);
    } catch (error: unknown) {
      logError('Error deleting attachment', error);
      addToast({ title: 'Error', color: 'danger', description: tokenContext.toastMessages.actionFailed });
      return;
    }
    setTestCase((now) => ({ ...now, Attachments: now.Attachments?.filter(({ id }) => id !== attachmentId) }));
  };

  const onStepUpdate = (stepId: number, changeStep: StepType) => {
    if (changeStep.editState === 'notChanged') {
      changeStep.editState = 'changed';
    }

    if (!testCase.Steps) {
      return;
    }

    setTestCase({
      ...testCase,
      Steps: testCase.Steps.map((step) => {
        if (step.id === stepId) {
          return changeStep;
        } else {
          return step;
        }
      }),
    });
  };

  // previous/next through the table's current order
  const index = nav ? nav.ids.indexOf(Number(caseId)) : -1;
  const prevId = index > 0 ? nav?.ids[index - 1] : undefined;
  const nextId = index >= 0 ? nav?.ids[index + 1] : undefined;
  const step = (id: number | undefined) => {
    if (id === undefined || !nav) return;
    if (isDirty && !window.confirm(messages.areYouSureLeave)) return;
    setIsDirty(false);
    nav.open(id);
  };
  const close = () => {
    if (isDirty && !window.confirm(messages.areYouSureLeave)) return;
    setIsDirty(false);
    nav?.close();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="listbox"], [role="menu"]')) return;
      if (e.key === 'ArrowUp') step(prevId);
      else if (e.key === 'ArrowDown') step(nextId);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // owners: project members and the project's creator, plus the current owner when they are neither (an admin)
  useEffect(() => {
    const loadPeople = async () => {
      if (!tokenContext.isSignedIn()) return;
      const members: MemberType[] = await fetchProjectMembersForRun(tokenContext.token.access_token, projectId);
      const list = members
        .filter((m) => m.User?.id)
        .map((m) => ({ id: m.User.id as number, username: m.User.username, avatarPath: m.User.avatarPath }));
      const ownerId = testCase.ownerUserId;
      if (ownerId && !list.some((p) => p.id === ownerId)) {
        try {
          const owner = await findUser(tokenContext.token.access_token, ownerId);
          if (owner) list.push({ id: ownerId, username: owner.username, avatarPath: owner.avatarPath ?? null });
        } catch (error: unknown) {
          logError('Error fetching case owner', error);
        }
      }
      setPeople(list);
    };
    loadPeople();
  }, [tokenContext, projectId, testCase.ownerUserId]);

  // the case as the server has it: steps start unchanged
  const applyCase = (data: CaseType) => {
    const steps = data.Steps ?? [];
    steps.forEach((step: StepType) => {
      step.editState = 'notChanged';
    });
    // set idCounter to the max step id to avoid id conflict for new steps
    // id is not reflected on database
    setIdCounter(steps.reduce((maxId: number, step: StepType) => Math.max(maxId, step.id), 0));
    setTestCase(data);
    setSelectedTags(Array.isArray(data.Tags) ? data.Tags : []);
    setIsDirty(false);
  };

  // not the whole context: it is a new object on every draw, and loading again would replace what is typed
  const jwt = tokenContext.token.access_token;
  const isSignedIn = tokenContext.isSignedIn();
  const loadCase = useCallback(async () => {
    if (!isSignedIn) return;
    try {
      applyCase(await fetchCase(jwt, Number(caseId)));
    } catch (error: unknown) {
      logError('Error fetching case data', error);
    }
  }, [jwt, isSignedIn, caseId]);

  useEffect(() => {
    loadCase();
  }, [loadCase]);

  /** One call for fields, steps and tags; false when it was refused or failed, or more was typed meanwhile. */
  const save = async () => {
    if (isTooLong(testCase.title)) return false;
    setIsUpdating(true);
    try {
      const saved = await saveCaseFull(tokenContext.token.access_token, Number(caseId), {
        fields: sentFields(testCase),
        steps: testCase.Steps ?? [],
        tagIds: selectedTags.map((tag) => tag.id),
        expectedUpdatedAt: testCase.updatedAt ?? '',
      });
      const { testCase: next, isTyped } = keepTyped(testCase, latest.current.testCase, saved);
      const areTagsChanged = latest.current.selectedTags !== selectedTags;
      setIdCounter(Math.max(0, ...(next.Steps ?? []).map((step) => step.id)));
      setTestCase(next);
      if (!areTagsChanged) setSelectedTags(saved.Tags ?? []);
      setIsDirty(isTyped || areTagsChanged);
      addToast({ title: 'Success', color: 'success', description: messages.updatedTestCase });
      nav?.refreshTable();
      return !isTyped && !areTagsChanged;
    } catch (error) {
      logError('Error updating test case', error);
      if (error instanceof Error && error.cause === 409) {
        addToast({
          title: 'Error',
          color: 'danger',
          description: messages.caseConflict,
          timeout: 15000,
          endContent: (
            <Button
              size="sm"
              variant="flat"
              color="danger"
              className="text-danger-700 dark:text-danger-600"
              onPress={loadCase}
            >
              {messages.reload}
            </Button>
          ),
        });
      } else {
        addToast({ title: 'Error', description: messages.errorUpdatingTestCase, color: 'danger' });
      }
      return false;
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <>
      <div className="border-b w-full p-3 flex items-center justify-between gap-2 max-md:flex-wrap">
        <div className="flex items-center min-w-0 max-md:w-full">
          <Tooltip content={messages.close} placement="left">
            <Button isIconOnly size="sm" variant="light" aria-label={messages.close} onPress={close}>
              <X size={16} />
            </Button>
          </Tooltip>
          <Button
            isIconOnly
            size="sm"
            variant="light"
            aria-label={messages.previous}
            isDisabled={prevId === undefined}
            onPress={() => step(prevId)}
          >
            <ChevronUp size={16} />
          </Button>
          <Button
            isIconOnly
            size="sm"
            variant="light"
            aria-label={messages.next}
            isDisabled={nextId === undefined}
            onPress={() => step(nextId)}
          >
            <ChevronDown size={16} />
          </Button>
          {index >= 0 && nav && (
            <span className="text-sm text-default-500 whitespace-nowrap ms-1" data-testid="case-position">
              {messages.position.replace('{index}', String(index + 1)).replace('{count}', String(nav.ids.length))}
            </span>
          )}
          <span className="text-default-500 ms-2 whitespace-nowrap">{itemRef('TC', testCase.number)}</span>
          <h2 className="font-semibold ms-2 truncate">{testCase.title}</h2>
          {isDeleted && (
            <Chip size="sm" color="default" className="ms-2">
              {messages.caseDeleted}
            </Chip>
          )}
        </div>
        <div className="flex items-center gap-1 max-md:ms-auto">
          {nav && (
            <Tooltip content={nav.isExpanded ? messages.collapse : messages.expand} placement="left">
              <Button
                isIconOnly
                size="sm"
                variant="light"
                className="max-md:hidden"
                aria-label={nav.isExpanded ? messages.collapse : messages.expand}
                onPress={() => nav.setExpanded(!nav.isExpanded)}
              >
                {nav.isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </Button>
            </Tooltip>
          )}
          <Button
            startContent={
              <Badge isInvisible={!isDirty} color="danger" size="sm" content="" shape="circle">
                <Save size={16} />
              </Badge>
            }
            size="sm"
            isDisabled={!canEdit}
            color="primary"
            isLoading={isUpdating}
            onPress={save}
          >
            {isUpdating ? messages.updating : messages.update}
          </Button>
          {nav && nav.newCaseId === Number(caseId) && (
            <Button
              size="sm"
              color="primary"
              variant="flat"
              isDisabled={!canEdit || isUpdating}
              onPress={async () => {
                if (await save()) await nav.create(testCase.folderId);
              }}
            >
              {messages.createAndNext}
            </Button>
          )}
        </div>
      </div>

      <Tabs aria-label="case tabs" variant="underlined" classNames={{ cursor: 'bg-primary' }} className="px-3 pt-2">
        <Tab key="details" title={messages.details}>
          <div className="@container flex flex-col gap-4 p-3 pt-2">
            <SectionCard title={messages.basic}>
              <Input
                isReadOnly={!canEdit}
                size="sm"
                type="text"
                variant="bordered"
                label={messages.title}
                value={testCase.title}
                isInvalid={isTooLong(testCase.title)}
                errorMessage={messages.tooLong}
                onChange={(e) => {
                  edit({ title: e.target.value });
                }}
              />

              {testCase.externalId && (
                <Input isReadOnly size="sm" variant="bordered" label={messages.key} value={testCase.externalId} />
              )}

              <Textarea
                isReadOnly={!canEdit}
                size="sm"
                variant="bordered"
                label={messages.description}
                placeholder={messages.testCaseDescription}
                value={testCase.description}
                onValueChange={(changeValue) => {
                  edit({ description: changeValue });
                }}
              />

              <div className="grid gap-3 @sm:grid-cols-2">
                <Select
                  isDisabled={!canEdit}
                  size="sm"
                  variant="bordered"
                  label={messages.owner}
                  selectedKeys={[testCase.ownerUserId ? String(testCase.ownerUserId) : 'none']}
                  onSelectionChange={(keys) => {
                    if (keys === 'all' || keys.size === 0) return;
                    const key = String(Array.from(keys)[0]);
                    edit({ ownerUserId: key === 'none' ? null : Number(key) });
                  }}
                  items={[{ id: 0, username: messages.noOwner, avatarPath: null }, ...people]}
                >
                  {(person) => (
                    <SelectItem
                      key={person.id === 0 ? 'none' : String(person.id)}
                      textValue={person.username}
                      startContent={
                        person.id === 0 ? undefined : (
                          <UserAvatar size={18} username={person.username} avatarPath={person.avatarPath} />
                        )
                      }
                    >
                      {person.username}
                    </SelectItem>
                  )}
                </Select>

                <CaseTagsEditor
                  isDisabled={!canEdit}
                  projectId={projectId}
                  selectedTags={selectedTags}
                  onChange={(tags) => {
                    setSelectedTags(tags);
                    setIsDirty(true);
                  }}
                  messages={messages}
                />

                <Select
                  isDisabled={!canEdit}
                  size="sm"
                  variant="bordered"
                  selectedKeys={[priorities[testCase.priority].uid]}
                  onSelectionChange={(newSelection) => {
                    if (newSelection !== 'all' && newSelection.size !== 0) {
                      const selectedUid = Array.from(newSelection)[0];
                      const index = priorities.findIndex((priority) => priority.uid === selectedUid);
                      edit({ priority: index });
                    }
                  }}
                  startContent={
                    <Circle
                      size={8}
                      color={priorities[testCase.priority].color}
                      fill={priorities[testCase.priority].color}
                    />
                  }
                  label={messages.priority}
                >
                  {priorities.map((priority) => (
                    <SelectItem key={priority.uid}>{priorityMessages[priority.uid]}</SelectItem>
                  ))}
                </Select>

                <Select
                  isDisabled={!canEdit}
                  size="sm"
                  variant="bordered"
                  selectedKeys={[testTypes[testCase.type].uid]}
                  onSelectionChange={(newSelection) => {
                    if (newSelection !== 'all' && newSelection.size !== 0) {
                      const selectedUid = Array.from(newSelection)[0];
                      const index = testTypes.findIndex((type) => type.uid === selectedUid);
                      edit({ type: index });
                    }
                  }}
                  label={messages.type}
                >
                  {testTypes.map((type) => (
                    <SelectItem key={type.uid}>{testTypeMessages[type.uid]}</SelectItem>
                  ))}
                </Select>

                <Select
                  isDisabled={!canEdit}
                  size="sm"
                  variant="bordered"
                  selectedKeys={[automationStatuses[testCase.automationStatus].uid]}
                  onSelectionChange={(newSelection) => {
                    if (newSelection !== 'all' && newSelection.size !== 0) {
                      const selectedUid = Array.from(newSelection)[0];
                      const index = automationStatuses.findIndex((status) => status.uid === selectedUid);
                      edit({ automationStatus: index });
                    }
                  }}
                  label={messages.automationStatus}
                >
                  {automationStatuses.map((status, i) => (
                    <SelectItem key={status.uid}>{automationLabels[i]}</SelectItem>
                  ))}
                </Select>

                <Select
                  isDisabled={!canEdit}
                  size="sm"
                  variant="bordered"
                  selectedKeys={[templates[testCase.template].uid]}
                  onSelectionChange={(newSelection) => {
                    if (newSelection !== 'all' && newSelection.size !== 0) {
                      const selectedUid = Array.from(newSelection)[0];
                      const index = templates.findIndex((template) => template.uid === selectedUid);
                      edit({ template: index });
                    }
                  }}
                  label={messages.template}
                >
                  {templates.map((template) => (
                    <SelectItem key={template.uid}>{messages[template.uid]}</SelectItem>
                  ))}
                </Select>
              </div>
            </SectionCard>

            <SectionCard title={messages.testDetail}>
              <Textarea
                isReadOnly={!canEdit}
                size="sm"
                variant="bordered"
                label={messages.preconditions}
                value={testCase.preConditions}
                onValueChange={(changeValue) => {
                  edit({ preConditions: changeValue });
                }}
              />

              {/* with steps, each step has its own */}
              {!isStepCase && (
                <Textarea
                  isReadOnly={!canEdit}
                  size="sm"
                  variant="bordered"
                  label={messages.expectedResult}
                  value={testCase.expectedResults}
                  description={showExpectedHints && <WritingHints hints={expected.settled} messages={messages} />}
                  onFocus={expected.onFocus}
                  onBlur={expected.onBlur}
                  onValueChange={(changeValue) => {
                    edit({ expectedResults: changeValue });
                  }}
                />
              )}
            </SectionCard>

            {isStepCase && (
              <SectionCard
                title={messages.steps}
                actions={
                  <Button
                    startContent={<Plus size={16} />}
                    size="sm"
                    isDisabled={!canEdit}
                    variant="flat"
                    onPress={() => onPlusClick(1)}
                  >
                    {messages.newStep}
                  </Button>
                }
              >
                {testCase.Steps && (
                  <CaseStepsEditor
                    isDisabled={!canEdit}
                    steps={testCase.Steps}
                    onStepUpdate={onStepUpdate}
                    onStepPlus={onPlusClick}
                    onStepDelete={onDeleteClick}
                    messages={messages}
                  />
                )}
              </SectionCard>
            )}

            <SectionCard title={messages.attachments}>
              {testCase.Attachments && (
                <AttachmentsEditor
                  isDisabled={!canEdit}
                  attachments={testCase.Attachments}
                  onAttachmentDownload={(attachmentId: number, downloadFileName: string) =>
                    fetchDownloadAttachment(tokenContext.token.access_token, attachmentId, downloadFileName)
                  }
                  onAttachmentDelete={onAttachmentDelete}
                  onFilesDrop={handleDrop}
                  onFilesInput={handleInput}
                  messages={messages}
                />
              )}
            </SectionCard>
          </div>
        </Tab>
        <Tab key="history" title={historyMessages.title}>
          <div className="p-5 pt-2">
            <History
              entityType="case"
              entityId={Number(caseId)}
              messages={historyMessages}
              refreshKey={`${testCase.updatedAt}-${testCase.Attachments?.length}`}
            />
          </div>
        </Tab>
      </Tabs>
    </>
  );
}
