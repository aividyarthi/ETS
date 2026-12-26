'use client';
import { useContext, useState } from 'react';
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@heroui/react';
import { exportRunList } from './runsControl';
import { TokenContext } from '@/utils/TokenProvider';
import { RunsMessages } from '@/types/run';
import { logError } from '@/utils/errorHandler';

type Props = {
  projectId: string;
  onClose: () => void;
  messages: RunsMessages;
};

/** Mounted only while open. A failed download shows inside and keeps it open; it can't be closed while downloading. */
export default function ExportRunsDialog({ projectId, onClose, messages }: Props) {
  const context = useContext(TokenContext);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [hasFailed, setHasFailed] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // a date field accepts years over 9999, which the server refuses
  const isPeriod = from.length === 10 && to.length === 10 && from <= to;

  const download = async () => {
    setIsDownloading(true);
    setHasFailed(false);
    try {
      await exportRunList(context.token.access_token, Number(projectId), from, to);
      onClose();
    } catch (error: unknown) {
      logError('Error exporting run list', error);
      setHasFailed(true);
      setIsDownloading(false);
    }
  };

  return (
    <Modal isOpen onOpenChange={(open) => !open && !isDownloading && onClose()}>
      <ModalContent>
        <ModalHeader>{messages.exportRunList}</ModalHeader>
        <ModalBody>
          <div className="flex gap-2">
            <Input size="sm" type="date" label={messages.fromUtc} value={from} onValueChange={setFrom} />
            <Input size="sm" type="date" label={messages.toUtc} value={to} onValueChange={setTo} />
          </div>
          <p className="text-sm text-default-500">{messages.exportListHint}</p>
          {hasFailed && (
            <p className="text-sm text-danger-600" role="alert">
              {messages.exportListFailed}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" isDisabled={isDownloading} onPress={onClose}>
            {messages.close}
          </Button>
          <Button color="primary" isLoading={isDownloading} isDisabled={!isPeriod} onPress={download}>
            {messages.download}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
