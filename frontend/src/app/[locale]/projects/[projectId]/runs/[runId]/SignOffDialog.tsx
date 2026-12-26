'use client';
import { useContext, useEffect, useState } from 'react';
import { Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Textarea } from '@heroui/react';
import { fetchRun, signOffRun } from '../runsControl';
import RunCaseStatus from './RunCaseStatus';
import { TokenContext } from '@/utils/TokenProvider';
import { RESULT_ORDER, testRunCaseStatus } from '@/config/selection';
import { RunMessages, RunStatusCountType, RunType } from '@/types/run';
import { TestRunCaseStatusMessages } from '@/types/status';
import { logError } from '@/utils/errorHandler';

type Props = {
  run: RunType;
  onClose: () => void;
  onSignedOff: () => void;
  messages: RunMessages;
  testRunCaseStatusMessages: TestRunCaseStatusMessages;
};

// Untested, Failed, Retest, Blocked
const NOT_PASSED = [0, 2, 3, 5];

/** Mounted only while open. A refusal (independence, lock) shows inside and keeps it open. */
export default function SignOffDialog({ run, onClose, onSignedOff, messages, testRunCaseStatusMessages }: Props) {
  const context = useContext(TokenContext);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // the page's own counts may be older than a teammate's results; null until loaded, and no signing before that
  const [statusCounts, setStatusCounts] = useState<RunStatusCountType[] | null>(null);
  const jwt = context.token.access_token;
  const loadFailed = context.toastMessages.actionFailed;
  useEffect(() => {
    fetchRun(jwt, run.id)
      .then((data) => setStatusCounts(data.statusCounts))
      .catch((e: unknown) => {
        logError('Error fetching result counts', e);
        setError(loadFailed);
      });
  }, [jwt, run.id, loadFailed]);

  const countOf = (status: number) => statusCounts?.find((c) => c.status === status)?.count ?? 0;
  const notPassed = NOT_PASSED.reduce((sum, s) => sum + countOf(s), 0);

  const signOff = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await signOffRun(context.token.access_token, run.id, comment);
      onClose();
      onSignedOff();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
      setIsSaving(false);
    }
  };

  return (
    <Modal isOpen onOpenChange={(open) => !open && onClose()}>
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          {messages.signOffTitle}
          <span className="text-sm font-normal text-default-500">{run.name}</span>
        </ModalHeader>
        <ModalBody>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm" data-testid="sign-off-counts">
            {RESULT_ORDER.map((status) => {
              const uid = testRunCaseStatus[status].uid;
              return (
                <span key={uid} className="flex items-center gap-1">
                  <RunCaseStatus uid={uid} />
                  {testRunCaseStatusMessages[uid]}
                  <span className="font-bold">{statusCounts ? countOf(status) : '–'}</span>
                </span>
              );
            })}
          </div>
          {notPassed > 0 && (
            <p className="text-sm text-warning" data-testid="sign-off-warning">
              {messages.notPassedWarning.replace('{count}', String(notPassed))}
            </p>
          )}
          <Textarea label={messages.commentOptional} value={comment} onValueChange={setComment} />
          {error && (
            <p className="text-sm text-danger-600" role="alert" data-testid="sign-off-error">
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
            isDisabled={!statusCounts}
            onPress={signOff}
            data-testid="sign-off-confirm"
          >
            {messages.signOff}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
