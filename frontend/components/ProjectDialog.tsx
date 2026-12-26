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
import { ProjectType, ProjectDialogMessages } from '@/types/project';
import { ProjectKeyError } from '@/utils/projectsControl';
import { TokenContext } from '@/utils/TokenProvider';

type Props = {
  isOpen: boolean;
  editingProject: ProjectType | null;
  onCancel: () => void;
  /** A rejection keeps the dialog as it is; a ProjectKeyError is shown at the key. */
  onSubmit: (name: string, key: string, detail: string, isPublic: boolean) => Promise<void>;
  projectDialogMessages: ProjectDialogMessages;
};

export default function ProjectDialog({ isOpen, editingProject, onCancel, onSubmit, projectDialogMessages }: Props) {
  const context = useContext(TokenContext);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [projectName, setProjectName] = useState({
    text: editingProject ? editingProject.name : '',
    isInvalid: false,
    errorMessage: '',
  });

  const [projectKey, setProjectKey] = useState({ text: editingProject?.key ?? '', errorMessage: '' });

  const [projectDetail, setProjectDetail] = useState({
    text: editingProject ? editingProject.detail : '',
    isInvalid: false,
    errorMessage: '',
  });

  const [isProjectPublic, setIsProjectPublic] = useState(editingProject ? editingProject.isPublic : false);

  useEffect(() => {
    setProjectKey({ text: editingProject?.key ?? '', errorMessage: '' });
    if (editingProject) {
      setProjectName({
        ...projectName,
        text: editingProject.name,
      });

      setProjectDetail({
        ...projectDetail,
        text: editingProject.detail ? editingProject.detail : '',
      });

      setIsProjectPublic(editingProject.isPublic);
    } else {
      setProjectName({
        ...projectName,
        text: '',
      });

      setProjectDetail({
        ...projectDetail,
        text: '',
      });

      setIsProjectPublic(false);
    }
    // isOpen: the dialog stays mounted, so a ticked Public would carry over to the next new project
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingProject, isOpen]);

  const clear = () => {
    setProjectName({
      isInvalid: false,
      text: '',
      errorMessage: '',
    });
    setProjectDetail({
      isInvalid: false,
      text: '',
      errorMessage: '',
    });
  };

  const validate = async () => {
    if (!projectName.text) {
      setProjectName({
        text: '',
        isInvalid: true,
        errorMessage: projectDialogMessages.pleaseEnter,
      });

      return;
    }

    if (!/^[A-Z][A-Z0-9]{1,2}$/.test(projectKey.text)) {
      setProjectKey({ ...projectKey, errorMessage: projectDialogMessages.keyRule });
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(projectName.text, projectKey.text, projectDetail.text, isProjectPublic);
      clear();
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
            isInvalid={projectName.isInvalid}
            errorMessage={projectName.errorMessage}
            onChange={(e) => {
              setProjectName({
                ...projectName,
                text: e.target.value,
              });
            }}
          />
          <Input
            type="text"
            label={projectDialogMessages.projectKey}
            value={projectKey.text}
            maxLength={3}
            isReadOnly={editingProject?.keyLocked}
            description={editingProject?.keyLocked ? projectDialogMessages.keyLocked : projectDialogMessages.keyHint}
            isInvalid={Boolean(projectKey.errorMessage)}
            errorMessage={projectKey.errorMessage}
            onChange={(e) => setProjectKey({ text: e.target.value.trim().toUpperCase(), errorMessage: '' })}
          />
          <Textarea
            label={projectDialogMessages.projectDetail}
            value={projectDetail.text}
            isInvalid={projectDetail.isInvalid}
            errorMessage={projectDetail.errorMessage}
            onChange={(e) => {
              setProjectDetail({
                ...projectDetail,
                text: e.target.value,
              });
            }}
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
            {editingProject ? projectDialogMessages.update : projectDialogMessages.create}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
