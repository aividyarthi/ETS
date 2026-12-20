'use client';
import { useState, useContext } from 'react';
import { Button, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Spinner, addToast } from '@heroui/react';
import { Copy, Forward } from 'lucide-react';
import { CasesMessages } from '@/types/case';
import { moveCases, cloneCases } from '@/utils/caseControl';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';

type Props = {
  isOpen: boolean;
  testCaseIds: number[];
  projectId: string;
  targetFolderId?: number;
  isDisabled: boolean;
  onCancel: () => void;
  onMoved: () => void;
  messages: CasesMessages;
  token: string;
};

export default function CaseDialog({
  isOpen,
  testCaseIds,
  projectId,
  targetFolderId,
  isDisabled,
  onCancel,
  onMoved,
  messages,
  token,
}: Props) {
  const [isProcessing, setIsProcessing] = useState(false);
  const context = useContext(TokenContext);

  const showActionFailed = (what: string, error: unknown) => {
    logError(what, error);
    addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
  };

  const handleMove = async () => {
    if (!targetFolderId) {
      return;
    }

    setIsProcessing(true);
    try {
      await moveCases(token, testCaseIds, targetFolderId, Number(projectId));
      addToast({
        title: 'Success',
        color: 'success',
        description: messages.casesMoved,
      });
      onMoved();
      onCancel();
    } catch (error: unknown) {
      showActionFailed('Error moving cases', error);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleClone = async () => {
    if (!targetFolderId) {
      return;
    }

    setIsProcessing(true);
    try {
      await cloneCases(token, testCaseIds, targetFolderId, Number(projectId));
      addToast({ title: 'Success', color: 'success', description: messages.casesCloned });
      onCancel();
    } catch (error: unknown) {
      showActionFailed('Error cloning cases', error);
    } finally {
      setIsProcessing(false);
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
        <ModalHeader className="flex flex-col gap-1">{messages.selectAction}</ModalHeader>
        <ModalBody>
          <p>
            {testCaseIds.length} {messages.casesSelected}
          </p>
        </ModalBody>
        <ModalFooter>
          {isProcessing ? (
            <Spinner />
          ) : (
            <>
              <Button variant="light" size="sm" onPress={onCancel}>
                {messages.close}
              </Button>
              <Button
                color="primary"
                size="sm"
                onPress={handleClone}
                startContent={<Copy size={16} />}
                isDisabled={isDisabled}
              >
                {messages.clone}
              </Button>
              <Button
                color="primary"
                size="sm"
                onPress={handleMove}
                startContent={<Forward size={16} />}
                isDisabled={isDisabled}
              >
                {messages.move}
              </Button>
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
