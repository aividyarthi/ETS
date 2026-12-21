'use client';
import { useEffect, useState } from 'react';
import { Button, Input, Textarea, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter } from '@heroui/react';
import { PlansMessages } from '@/types/plan';

type Props = {
  isOpen: boolean;
  /** null: a new plan. */
  editing: { title: string; description: string | null } | null;
  onCancel: () => void;
  onSubmit: (title: string, description: string) => Promise<void>;
  messages: PlansMessages;
};

export default function PlanDialog({ isOpen, editing, onCancel, onSubmit, messages }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isInvalid, setIsInvalid] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(editing?.title ?? '');
    setDescription(editing?.description ?? '');
    setIsInvalid(false);
  }, [isOpen, editing]);

  const submit = async () => {
    if (!title.trim()) {
      setIsInvalid(true);
      return;
    }
    setIsSaving(true);
    try {
      await onSubmit(title.trim(), description);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onOpenChange={onCancel}>
      <ModalContent>
        <ModalHeader>{editing ? messages.editPlan : messages.newPlan}</ModalHeader>
        <ModalBody>
          <Input
            size="sm"
            label={messages.title}
            value={title}
            isInvalid={isInvalid}
            errorMessage={isInvalid ? messages.pleaseEnter : ''}
            onValueChange={(value) => {
              setTitle(value);
              setIsInvalid(false);
            }}
            autoFocus
          />
          <Textarea size="sm" label={messages.description} value={description} onValueChange={setDescription} />
        </ModalBody>
        <ModalFooter>
          <Button variant="light" size="sm" onPress={onCancel}>
            {messages.close}
          </Button>
          <Button color="primary" size="sm" isLoading={isSaving} onPress={submit}>
            {editing ? messages.update : messages.create}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
