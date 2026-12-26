'use client';
import { useState, useEffect, useContext, useRef } from 'react';
import { Button, Card, CardBody, Input, Radio, RadioGroup, Textarea, addToast } from '@heroui/react';
import { Archive } from 'lucide-react';
import { useCrumbs, useSetProject } from '../ProjectKeyProvider';
import ProjectTagsManager from './ProjectTagsManager';
import { SettingsMessages } from '@/types/settings';
import { TokenContext } from '@/utils/TokenProvider';
import { PROJECT_TEXT_MAX } from '@/config/selection';
import { ProjectKeyError, archiveProject, fetchProject, updateProject } from '@/utils/projectsControl';
import { ProjectDialogMessages, ProjectType } from '@/types/project';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import PageHeader from '@/components/PageHeader';
import PublicityChip from '@/components/PublicityChip';
import { useRouter } from '@/src/i18n/routing';
import { UserType } from '@/types/user';
import { findUser } from '@/utils/usersControl';
import { logError } from '@/utils/errorHandler';
import { useFormGuard } from '@/utils/formGuard';
import UserAvatar from '@/components/UserAvatar';

type Props = {
  projectId: string;
  messages: SettingsMessages;
  projectDialogMessages: ProjectDialogMessages;
  locale: string;
};

const fieldsOf = (project: ProjectType | null) => ({
  name: project?.name ?? '',
  key: project?.key ?? '',
  detail: project?.detail ?? '',
  isPublic: project?.isPublic ?? false,
});

const noErrors = { name: '', key: '', detail: '' };

export default function SettingsPage({ projectId, messages, projectDialogMessages, locale }: Props) {
  const context = useContext(TokenContext);
  const jwt = context.token.access_token;
  const router = useRouter();
  const [project, setProject] = useState<ProjectType | null>(null);
  const [owner, setOwner] = useState<UserType | null>(null);
  const [fields, setFields] = useState(fieldsOf(null));
  const [errors, setErrors] = useState(noErrors);
  const canEdit = project !== null && context.isProjectOwner(Number(projectId));

  // the token alone: the context is a new object now and then, and loading again would drop what is typed
  useEffect(() => {
    async function fetchDataEffect() {
      if (!jwt) return;
      try {
        const data: ProjectType = await fetchProject(jwt, Number(projectId));
        setProject(data);
        setFields(fieldsOf(data));
        if (data.userId) setOwner(await findUser(jwt, data.userId));
      } catch (error: unknown) {
        logError('Error fetching project data:', error);
      }
    }

    fetchDataEffect();
  }, [jwt, projectId]);

  // from the present values: the radio buttons keep an old handler
  const change = (part: Partial<typeof fields>) => setFields((now) => ({ ...now, ...part }));
  const saved = fieldsOf(project);
  const isDirty = (Object.keys(fields) as (keyof typeof fields)[]).some((name) => fields[name] !== saved[name]);
  useFormGuard(isDirty, messages.areYouSureLeave);

  const setProjectOfPages = useSetProject();
  const isSaving = useRef(false);
  const save = async () => {
    if (!project || isSaving.current) return;
    const tooLong = (text: string) => (text.length > PROJECT_TEXT_MAX ? projectDialogMessages.tooLong : '');
    const wrong = {
      name: fields.name ? tooLong(fields.name) : projectDialogMessages.pleaseEnter,
      key: /^[A-Z][A-Z0-9]{1,2}$/.test(fields.key) ? '' : projectDialogMessages.keyRule,
      detail: tooLong(fields.detail),
    };
    setErrors(wrong);
    if (wrong.name || wrong.key || wrong.detail) return;

    isSaving.current = true;
    try {
      const answer = await updateProject(jwt, project.id, fields.name, fields.key, fields.detail, fields.isPublic);
      const updated = { ...project, ...answer }; // the answer has no keyLocked
      setProject(updated);
      setFields((now) => (now === fields ? fieldsOf(updated) : now)); // typed meanwhile: keep it, still unsaved
      setProjectOfPages(updated);
      addToast({ title: messages.projectSaved, color: 'success' });
    } catch (error: unknown) {
      if (error instanceof ProjectKeyError) setErrors({ ...noErrors, key: error.message });
      else addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
    } finally {
      isSaving.current = false;
    }
  };

  const cancel = () => {
    setFields(saved);
    setErrors(noErrors);
  };

  // archive confirm dialog
  const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);
  const isArchiving = useRef(false);
  const onConfirm = async () => {
    // a second click would get a 404 and report a failure
    if (isArchiving.current) return;
    isArchiving.current = true;
    try {
      await archiveProject(jwt, Number(projectId));
    } catch {
      isArchiving.current = false;
      addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
      return;
    }
    setIsArchiveDialogOpen(false);
    router.push(`/projects/`, { locale: locale });
  };

  return (
    <div className="mx-auto w-full max-w-4xl grow px-6 pt-6 pb-10">
      <PageHeader
        title={messages.projectManagement}
        crumbs={useCrumbs({ label: messages.projectManagement })}
        actions={
          canEdit && (
            <>
              <Button size="sm" variant="flat" isDisabled={!isDirty} onPress={cancel}>
                {messages.cancel}
              </Button>
              <Button size="sm" color="primary" isDisabled={!isDirty} onPress={save}>
                {messages.save}
              </Button>
            </>
          )
        }
      />

      <Card shadow="none" className="mb-6 border border-divider">
        <CardBody className="gap-4 p-5">
          <h2 className="font-semibold">{messages.projectDetails}</h2>
          <Input
            type="text"
            label={messages.projectName}
            value={fields.name}
            isReadOnly={!canEdit}
            isInvalid={Boolean(errors.name)}
            errorMessage={errors.name}
            onValueChange={(name) => {
              change({ name });
              setErrors((now) => ({ ...now, name: '' }));
            }}
          />
          <Input
            type="text"
            label={messages.projectKey}
            value={fields.key}
            maxLength={3}
            isReadOnly={!canEdit || project?.keyLocked}
            description={
              canEdit && (project?.keyLocked ? projectDialogMessages.keyLocked : projectDialogMessages.keyHint)
            }
            isInvalid={Boolean(errors.key)}
            errorMessage={errors.key}
            onValueChange={(key) => {
              change({ key: key.trim().toUpperCase() });
              setErrors((now) => ({ ...now, key: '' }));
            }}
          />
          <Textarea
            label={messages.projectDetail}
            value={fields.detail}
            isReadOnly={!canEdit}
            isInvalid={Boolean(errors.detail)}
            errorMessage={errors.detail}
            onValueChange={(detail) => {
              change({ detail });
              setErrors((now) => ({ ...now, detail: '' }));
            }}
          />
          <div className="flex flex-col gap-2">
            <span className="text-sm text-default-500">{messages.projectOwner}</span>
            <div className="flex min-w-0 items-center gap-2 wrap-anywhere">
              <UserAvatar size={24} username={owner?.username} avatarPath={owner?.avatarPath} />
              {owner?.username}
            </div>
          </div>
          {canEdit ? (
            <RadioGroup
              size="sm"
              orientation="horizontal"
              label={messages.publicity}
              description={projectDialogMessages.ifYouMakePublic}
              classNames={{ label: 'text-sm text-default-500', wrapper: 'gap-4' }}
              value={fields.isPublic ? 'public' : 'private'}
              onValueChange={(value) => change({ isPublic: value === 'public' })}
            >
              <Radio value="private">{messages.private}</Radio>
              <Radio value="public">{messages.public}</Radio>
            </RadioGroup>
          ) : (
            project && (
              <div className="flex flex-col items-start gap-2">
                <span className="text-sm text-default-500">{messages.publicity}</span>
                <PublicityChip
                  isPublic={project.isPublic}
                  publicText={messages.public}
                  privateText={messages.private}
                />
              </div>
            )
          )}
        </CardBody>
      </Card>

      <ProjectTagsManager projectId={projectId} messages={messages} />

      {canEdit && (
        <Card shadow="none" className="mt-6 border border-danger/50 bg-danger/5">
          <CardBody className="flex-row flex-wrap items-center justify-between gap-4 p-5">
            <div className="min-w-0 basis-96 grow">
              <h2 className="font-semibold">{messages.archiveProject}</h2>
              <p className="text-sm text-default-500">{messages.archiveExplained}</p>
            </div>
            <Button
              startContent={<Archive size={16} />}
              size="sm"
              color="danger"
              onPress={() => setIsArchiveDialogOpen(true)}
            >
              {messages.archiveProject}
            </Button>
          </CardBody>
        </Card>
      )}

      <DeleteConfirmDialog
        isOpen={isArchiveDialogOpen}
        onCancel={() => setIsArchiveDialogOpen(false)}
        onConfirm={onConfirm}
        closeText={messages.close}
        // a function: a "$&" in the name stays as it is
        title={messages.archiveQuestion.replace('{name}', () => project?.name ?? '')}
        confirmText={messages.archiveExplained}
        deleteText={messages.archive}
      />
    </div>
  );
}
