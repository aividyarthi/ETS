'use client';
import { useState, useContext, useEffect } from 'react';
import { Button, Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, addToast } from '@heroui/react';
import { Copy, Forward } from 'lucide-react';
import FolderSelect from './FolderSelect';
import { CasesMessages } from '@/types/case';
import { moveCases, cloneCases } from '@/utils/caseControl';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';

type Props = {
  /** Copy to or Move to; null when closed. */
  mode: 'copy' | 'move' | null;
  testCaseIds: number[];
  projectId: string;
  isDisabled: boolean;
  onCancel: () => void;
  onDone: () => void;
  messages: CasesMessages;
  token: string;
};

export default function CaseMoveDialog({
  mode,
  testCaseIds,
  projectId,
  isDisabled,
  onCancel,
  onDone,
  messages,
  token,
}: Props) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [targetFolderId, setTargetFolderId] = useState<number | undefined>(undefined);
  const context = useContext(TokenContext);
  useEffect(() => setTargetFolderId(undefined), [mode]);

  const submit = async () => {
    if (!targetFolderId || !mode) return;
    setIsProcessing(true);
    try {
      if (mode === 'move') await moveCases(token, testCaseIds, targetFolderId, Number(projectId));
      else await cloneCases(token, testCaseIds, targetFolderId, Number(projectId));
      addToast({
        title: 'Success',
        color: 'success',
        description: mode === 'move' ? messages.casesMoved : messages.casesCloned,
      });
      onDone();
      onCancel();
    } catch (error: unknown) {
      logError(mode === 'move' ? 'Error moving cases' : 'Error cloning cases', error);
      addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal isOpen={mode !== null} onOpenChange={onCancel}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">{mode === 'move' ? messages.moveTo : messages.copyTo}</ModalHeader>
        <ModalBody>
          <p>
            {testCaseIds.length} {messages.casesSelected}
          </p>
          <FolderSelect
            projectId={projectId}
            label={messages.chooseFolder}
            value={targetFolderId}
            onChange={setTargetFolderId}
          />
        </ModalBody>
        <ModalFooter>
          <Button variant="light" size="sm" onPress={onCancel}>
            {messages.close}
          </Button>
          <Button
            color="primary"
            size="sm"
            onPress={submit}
            isLoading={isProcessing}
            startContent={mode === 'move' ? <Forward size={16} /> : <Copy size={16} />}
            isDisabled={isDisabled || !targetFolderId}
          >
            {mode === 'move' ? messages.move : messages.clone}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
