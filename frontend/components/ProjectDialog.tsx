'use client';
import { useContext, useState, useEffect } from 'react';
import {
  Button,
  Input,
  Textarea,
  Checkbox,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  addToast,
} from '@heroui/react';
import { ProjectDialogMessages } from '@/types/project';
import { PROJECT_TEXT_MAX } from '@/config/selection';
import { ProjectKeyError } from '@/utils/projectsControl';
import { TokenContext } from '@/utils/TokenProvider';

type Props = {
  isOpen: boolean;
  onCancel: () => void;
  /** A rejection keeps the dialog as it is; a ProjectKeyError is shown at the key. */
  onSubmit: (name: string, key: string, detail: string, isPublic: boolean) => Promise<void>;
  projectDialogMessages: ProjectDialogMessages;
};

export default function ProjectDialog({ isOpen, onCancel, onSubmit, projectDialogMessages }: Props) {
  const context = useContext(TokenContext);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [projectName, setProjectName] = useState({ text: '', errorMessage: '' });
  const [projectKey, setProjectKey] = useState({ text: '', errorMessage: '' });
  const [projectDetail, setProjectDetail] = useState({ text: '', errorMessage: '' });
  const [isProjectPublic, setIsProjectPublic] = useState(false);

  useEffect(() => {
    setProjectName({ text: '', errorMessage: '' });
    setProjectKey({ text: '', errorMessage: '' });
    setProjectDetail({ text: '', errorMessage: '' });
    setIsProjectPublic(false);
    // isOpen: the dialog stays mounted, so a ticked Public would carry over to the next new project
  }, [isOpen]);

  const validate = async () => {
    if (!projectName.text) {
      setProjectName({ text: '', errorMessage: projectDialogMessages.pleaseEnter });
      return;
    }

    if (projectName.text.length > PROJECT_TEXT_MAX) {
      setProjectName({ ...projectName, errorMessage: projectDialogMessages.tooLong });
      return;
    }

    if (projectDetail.text.length > PROJECT_TEXT_MAX) {
      setProjectDetail({ ...projectDetail, errorMessage: projectDialogMessages.tooLong });
      return;
    }

    if (!/^[A-Z][A-Z0-9]{1,2}$/.test(projectKey.text)) {
      setProjectKey({ ...projectKey, errorMessage: projectDialogMessages.keyRule });
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(projectName.text, projectKey.text, projectDetail.text, isProjectPublic);
    } catch (error: unknown) {
      if (error instanceof ProjectKeyError) setProjectKey({ ...projectKey, errorMessage: error.message });
      else addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={() => {
        onCancel();
      }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">{projectDialogMessages.project}</ModalHeader>
        <ModalBody>
          <Input
            type="text"
            label={projectDialogMessages.projectName}
            value={projectName.text}
            isInvalid={Boolean(projectName.errorMessage)}
            errorMessage={projectName.errorMessage}
            onChange={(e) => setProjectName({ text: e.target.value, errorMessage: '' })}
          />
          <Input
            type="text"
            label={projectDialogMessages.projectKey}
            value={projectKey.text}
            maxLength={3}
            description={projectDialogMessages.keyHint}
            isInvalid={Boolean(projectKey.errorMessage)}
            errorMessage={projectKey.errorMessage}
            onChange={(e) => setProjectKey({ text: e.target.value.trim().toUpperCase(), errorMessage: '' })}
          />
          <Textarea
            label={projectDialogMessages.projectDetail}
            value={projectDetail.text}
            isInvalid={Boolean(projectDetail.errorMessage)}
            errorMessage={projectDetail.errorMessage}
            onChange={(e) => setProjectDetail({ text: e.target.value, errorMessage: '' })}
          />
          <Checkbox isSelected={isProjectPublic} onValueChange={setIsProjectPublic}>
            {projectDialogMessages.public}
          </Checkbox>
          <div className="text-small text-default-500">{projectDialogMessages.ifYouMakePublic}</div>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onCancel}>
            {projectDialogMessages.close}
          </Button>
          <Button color="primary" isDisabled={isSubmitting} onPress={validate}>
            {projectDialogMessages.create}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
