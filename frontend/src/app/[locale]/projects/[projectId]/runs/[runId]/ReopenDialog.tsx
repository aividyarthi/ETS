'use client';
import { useContext, useState } from 'react';
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Textarea } from '@heroui/react';
import { reopenRun } from '../runsControl';
import { TokenContext } from '@/utils/TokenProvider';
import { RunMessages, RunType } from '@/types/run';

type Props = {
  run: RunType;
  onClose: () => void;
  onReopened: () => void;
  messages: RunMessages;
};

/** Mounted only while open. A refusal shows inside and keeps it open. */
export default function ReopenDialog({ run, onClose, onReopened, messages }: Props) {
  const context = useContext(TokenContext);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const reopen = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await reopenRun(context.token.access_token, run.id, reason);
      onClose();
      onReopened();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen onOpenChange={(open) => !open && onClose()}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          {messages.reopenTitle}
          <span className="text-sm font-normal text-default-500">{run.name}</span>
        </ModalHeader>
        <ModalBody>
          <Textarea label={messages.reopenReason} isRequired value={reason} onValueChange={setReason} autoFocus />
          {error && (
            <p className="text-sm text-danger-600" role="alert" data-testid="reopen-error">
              {error}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {messages.close}
          </Button>
          <Button
            color="primary"
            isLoading={isSaving}
            isDisabled={!reason.trim()}
            onPress={reopen}
            data-testid="reopen-confirm"
          >
            {messages.reopen}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
