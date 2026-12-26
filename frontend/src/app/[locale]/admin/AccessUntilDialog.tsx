import { Button, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Input } from '@heroui/react';
import { useState } from 'react';
import { isValidAccessUntil, todayUtc } from '../account/validate';
import { AdminMessages } from '@/types/user';

type Props = {
  accessUntil: string;
  onCancel: () => void;
  onSave: (accessUntil: string) => void;
  messages: AdminMessages;
};

/** Mounted per auditor, so it always starts at that account's date. */
export default function AccessUntilDialog({ accessUntil, onCancel, onSave, messages }: Props) {
  const [date, setDate] = useState(accessUntil);
  const [errorMessage, setErrorMessage] = useState('');

  const submit = () => {
    if (!isValidAccessUntil(date)) {
      setErrorMessage(messages.invalidAccessUntil);
      return;
    }
    onSave(date);
  };

  return (
    <Modal isOpen onOpenChange={onCancel}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">{messages.changeEndDate}</ModalHeader>
        <ModalBody>
          {errorMessage && <div className="text-danger-600">{errorMessage}</div>}
          <Input
            size="sm"
            type="date"
            label={messages.accessUntil}
            min={todayUtc()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onCancel}>
            {messages.close}
          </Button>
          <Button color="primary" onPress={submit}>
            {messages.save}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
