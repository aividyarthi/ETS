'use client';
import { useContext, useState } from 'react';
import {
  addToast,
  Button,
  Checkbox,
  CheckboxGroup,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Radio,
  RadioGroup,
} from '@heroui/react';
import { createRerun } from '../runsControl';
import { formatPlanId } from '../../plans/plansControl';
import AssigneePicker from './AssigneePicker';
import { useRouter } from '@/src/i18n/routing';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';
import { RESULT_ORDER, testRunCaseStatus } from '@/config/selection';
import { RunMessages, RunStatusCountType, RunType } from '@/types/run';
import { TestRunCaseStatusMessages } from '@/types/status';
import { MemberType } from '@/types/user';
import { LocaleCodeType } from '@/types/locale';

type Props = {
  projectId: string;
  run: RunType;
  statusCounts: RunStatusCountType[];
  members: MemberType[];
  onClose: () => void;
  messages: RunMessages;
  testRunCaseStatusMessages: TestRunCaseStatusMessages;
  locale: LocaleCodeType;
};

type Assign = 'keep' | 'person' | 'nobody';

// Failed, Blocked, Retest: the results that usually need another go
const DEFAULT_STATUSES = ['2', '5', '3'];

/** Mounted only while open, so every opening starts from the defaults. */
export default function RerunDialog({
  projectId,
  run,
  statusCounts,
  members,
  onClose,
  messages,
  testRunCaseStatusMessages,
  locale,
}: Props) {
  const context = useContext(TokenContext);
  const router = useRouter();
  const [name, setName] = useState(messages.rerunName.replace('{name}', run.name));
  const [statuses, setStatuses] = useState<string[]>(DEFAULT_STATUSES);
  const [assign, setAssign] = useState<Assign>('keep');
  const [personId, setPersonId] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const countOf = (status: number) => statusCounts.find((c) => c.status === status)?.count ?? 0;
  const caseCount = statuses.reduce((sum, s) => sum + countOf(Number(s)), 0);

  const create = async () => {
    setIsSaving(true);
    try {
      const created = await createRerun(context.token.access_token, run.id, {
        name: name.trim(),
        statuses: statuses.map(Number),
        assign: assign === 'keep' ? 'keep' : assign === 'person' ? personId : null,
      });
      onClose();
      router.push(`/projects/${projectId}/runs/${created.id}`, { locale });
    } catch (error: unknown) {
      logError('Error creating re-run', error);
      addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen onOpenChange={(open) => !open && onClose()}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          {messages.createRerun}
          <span className="text-sm font-normal text-default-500">{messages.rerunFrom.replace('{name}', run.name)}</span>
        </ModalHeader>
        <ModalBody>
          <Input
            label={messages.title}
            value={name}
            isInvalid={!name.trim()}
            errorMessage={!name.trim() ? messages.pleaseEnter : undefined}
            onValueChange={setName}
            autoFocus
          />
          <CheckboxGroup
            label={messages.includeResults}
            orientation="horizontal"
            value={statuses}
            onValueChange={setStatuses}
          >
            {RESULT_ORDER.map((status) => (
              <Checkbox key={status} value={String(status)}>
                {testRunCaseStatusMessages[testRunCaseStatus[status].uid]} ({countOf(status)})
              </Checkbox>
            ))}
          </CheckboxGroup>
          <RadioGroup label={messages.assignee} value={assign} onValueChange={(v) => setAssign(v as Assign)}>
            <Radio value="keep">{messages.keepAssignee}</Radio>
            <Radio value="person">{messages.onePerson}</Radio>
            <Radio value="nobody">{messages.nobody}</Radio>
          </RadioGroup>
          {assign === 'person' && (
            <AssigneePicker
              assigneeUserId={personId}
              members={members}
              isDisabled={false}
              unassignedLabel={messages.selectAssignee}
              searchPlaceholder={messages.searchAssignee}
              onAssign={setPersonId}
            />
          )}
          <p className="text-sm text-default-500" data-testid="rerun-case-count">
            {messages.casesCount.replace('{count}', String(caseCount))}
            {run.planId && ` · ${messages.keepsPlanLink.replace('{plan}', formatPlanId(run.planId))}`}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {messages.close}
          </Button>
          <Button
            color="primary"
            isLoading={isSaving}
            isDisabled={caseCount === 0 || !name.trim() || (assign === 'person' && personId === null)}
            onPress={create}
          >
            {messages.createRerun}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
