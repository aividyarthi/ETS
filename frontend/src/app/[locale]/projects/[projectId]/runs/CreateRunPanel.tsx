'use client';
import { useContext, useEffect, useState } from 'react';
import {
  addToast,
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  Input,
  Radio,
  RadioGroup,
  Textarea,
} from '@heroui/react';
import AssigneePicker from './[runId]/AssigneePicker';
import { createRunWithCases, fetchProjectMembersForRun } from './runsControl';
import { useRouter } from '@/src/i18n/routing';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';
import { CaseSelection, CreateRunMessages } from '@/types/run';
import { MemberType } from '@/types/user';
import { LocaleCodeType } from '@/types/locale';
import { isTooLong } from '@/config/selection';

type Props = {
  projectId: string;
  selection: CaseSelection;
  /** null when the screen cannot tell (a filter hides some of the selection's cases). */
  caseCount: number | null;
  /** Which cases, in words (e.g. "This folder and its subfolders"). */
  scopeLabel: string;
  open: boolean;
  onClose: () => void;
  messages: CreateRunMessages;
  locale: LocaleCodeType;
};

type Assign = 'owner' | 'person' | 'nobody';

export default function CreateRunPanel({
  projectId,
  selection,
  caseCount,
  scopeLabel,
  open,
  onClose,
  messages,
  locale,
}: Props) {
  const context = useContext(TokenContext);
  const router = useRouter();
  const [name, setName] = useState('');
  const [nameInvalid, setNameInvalid] = useState(false);
  const [description, setDescription] = useState('');
  const [assign, setAssign] = useState<Assign>('owner');
  const [personId, setPersonId] = useState<number | null>(null);
  const [members, setMembers] = useState<MemberType[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open || !context.isSignedIn()) return;
    fetchProjectMembersForRun(context.token.access_token, projectId)
      .then((data) => setMembers(data || []))
      .catch((error: unknown) => logError('Error fetching members', error));
  }, [open, context, projectId]);

  const close = () => {
    setName('');
    setNameInvalid(false);
    setDescription('');
    setAssign('owner');
    setPersonId(null);
    onClose();
  };

  const create = async () => {
    if (!name.trim()) {
      setNameInvalid(true);
      return;
    }
    if (isTooLong(name.trim()) || isTooLong(description)) return;
    setIsSaving(true);
    try {
      const run = await createRunWithCases(context.token.access_token, projectId, {
        name: name.trim(),
        description,
        selection,
        assign: assign === 'owner' ? 'owner' : assign === 'person' ? personId : null,
      });
      close();
      router.push(`/projects/${projectId}/runs/${run.id}`, { locale });
    } catch (error: unknown) {
      logError('Error creating run', error);
      const noCases = error instanceof Error && error.message === 'No cases to add';
      addToast({
        title: 'Error',
        color: 'danger',
        description: noCases ? messages.noCasesToAdd : context.toastMessages.actionFailed,
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    // picking a person in the list over the panel can count as a click beside it
    <Drawer isOpen={open} isDismissable={false} onOpenChange={(isOpen) => !isOpen && close()} placement="right">
      <DrawerContent>
        <DrawerHeader className="flex flex-col gap-1">
          {messages.createTestRun}
          <span className="text-sm font-normal text-default-500">
            {scopeLabel}
            {caseCount !== null && ` · ${caseCount} ${messages.casesCount}`}
          </span>
        </DrawerHeader>
        <DrawerBody>
          <Input
            label={messages.runName}
            value={name}
            isInvalid={nameInvalid || isTooLong(name.trim())}
            errorMessage={nameInvalid ? messages.pleaseEnter : messages.tooLong}
            onValueChange={(v) => {
              setName(v);
              setNameInvalid(false);
            }}
            autoFocus
          />
          <Textarea
            label={messages.runDescription}
            value={description}
            isInvalid={isTooLong(description)}
            errorMessage={messages.tooLong}
            onValueChange={setDescription}
          />
          <RadioGroup label={messages.assignTo} value={assign} onValueChange={(v) => setAssign(v as Assign)}>
            <Radio value="owner">{messages.caseOwners}</Radio>
            <Radio value="person">{messages.onePerson}</Radio>
            <Radio value="nobody">{messages.nobody}</Radio>
          </RadioGroup>
          {assign === 'person' && (
            <AssigneePicker
              assigneeUserId={personId}
              members={members}
              isDisabled={false}
              unassignedLabel={messages.pickPerson}
              searchPlaceholder={messages.searchMembers}
              onAssign={setPersonId}
            />
          )}
        </DrawerBody>
        <DrawerFooter>
          <Button variant="light" onPress={close}>
            {messages.close}
          </Button>
          <Button
            color="primary"
            isLoading={isSaving}
            isDisabled={assign === 'person' && personId === null}
            onPress={create}
          >
            {messages.create}
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
