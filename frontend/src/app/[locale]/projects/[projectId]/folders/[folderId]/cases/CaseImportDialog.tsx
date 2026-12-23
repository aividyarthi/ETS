'use client';
import { useCallback, useContext, useEffect, useMemo, useState, ChangeEvent, DragEvent } from 'react';
import { Alert, Button, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner } from '@heroui/react';
import { ArrowUpFromLine } from 'lucide-react';
import { fetchFolders } from '../../foldersControl';
import ImportMatchStep from './ImportMatchStep';
import ImportPreviewStep from './ImportPreviewStep';
import ImportResultStep from './ImportResultStep';
import { priorities, testTypes } from '@/config/selection';
import { CasesMessages } from '@/types/case';
import type { ImportColumns, ImportPreview, ImportResult, ImportSettings, PlanItem } from '@/types/caseImport';
import { FolderType } from '@/types/folder';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { confirmImport, fetchImportColumns, isChoice, previewImport, unmatchedValues } from '@/utils/caseImport';
import { TokenContext } from '@/utils/TokenProvider';
import { logError } from '@/utils/errorHandler';

type Props = {
  projectId: string;
  folderId: number;
  isDisabled: boolean;
  /** Cases were saved; the dialog stays open on its result. */
  onImported: () => void;
  onClose: () => void;
  messages: CasesMessages;
  priorityMessages: PriorityMessages;
  testTypeMessages: TestTypeMessages;
};

const MAX_FILE_SIZE = 10 * 1024 * 1024; // the server's limit; said here because it cuts a larger upload off

function saveCsv(text: string, fileName: string) {
  const url = window.URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.replace(/\.[^.]*$/, '')}-failed-rows.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

/** File, match columns, preview, result. Mounted while open, so it starts afresh each time. */
export default function CaseImportDialog({
  projectId,
  folderId,
  isDisabled,
  onImported,
  onClose,
  messages,
  priorityMessages,
  testTypeMessages,
}: Props) {
  const context = useContext(TokenContext);
  const jwt = context.token.access_token;
  const text = messages.importDialog;
  const [step, setStep] = useState<'file' | 'match' | 'preview' | 'result'>('file');
  const [folderName, setFolderName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [columns, setColumns] = useState<ImportColumns | null>(null);
  const [settings, setSettings] = useState<ImportSettings | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  // only what the person changed, by row, so it outlives a new preview of the same file
  const [ticks, setTicks] = useState<Record<number, boolean>>({});
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<{ reason: string; isStale: boolean } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    fetchFolders(jwt, Number(projectId))
      .then((folders: FolderType[]) => setFolderName(folders.find((f) => f.id === folderId)?.name ?? ''))
      .catch((e: unknown) => logError('Error fetching folders', e));
  }, [jwt, projectId, folderId]);

  const choiceLabels = useMemo(
    () => ({
      priority: priorities.map((p) => priorityMessages[p.uid]),
      type: testTypes.map((t) => testTypeMessages[t.uid]),
      automationStatus: [
        messages.automated,
        messages.automationNotRequired,
        messages.cannotBeAutomated,
        messages.obsolete,
      ],
    }),
    [messages, priorityMessages, testTypeMessages]
  );

  const run = async (work: () => Promise<void>, failed = context.toastMessages.actionFailed) => {
    setIsBusy(true);
    setError(null);
    try {
      await work();
    } catch (e: unknown) {
      logError('Error importing cases', e);
      const refused = e instanceof Error && e.cause !== undefined;
      setError({
        reason: refused ? e.message : failed,
        isStale: refused && e.cause === 409,
      });
    } finally {
      setIsBusy(false);
    }
  };

  const loadColumns = (chosen: File, sheet?: string) =>
    run(async () => {
      // a copy, so saving the file in Excel meanwhile can't change or break what was previewed
      const copy = chosen === file ? file : new File([await chosen.arrayBuffer()], chosen.name);
      const loaded = await fetchImportColumns(jwt, folderId, copy, sheet);
      setFile(copy);
      setColumns(loaded);
      setSettings(loaded.settings);
      setTicks({});
      setStep('match');
    });

  const chooseFile = (files: File[]) => {
    const [chosen] = files;
    if (files.length !== 1) return setError({ reason: text.one_file, isStale: false });
    if (chosen.size > MAX_FILE_SIZE) return setError({ reason: text.too_large, isStale: false });
    loadColumns(chosen);
  };

  const showPreview = () =>
    run(async () => {
      if (!file || !settings) return;
      setPreview(await previewImport(jwt, folderId, file, settings));
      setStep('preview');
    });

  const isTicked = (item: PlanItem) => ticks[item.row] ?? item.ticked;
  const onTick = useCallback((row: number, value: boolean) => setTicks((prev) => ({ ...prev, [row]: value })), []);
  const chosenCount = preview?.items.filter(isTicked).length ?? 0;

  const save = () =>
    run(async () => {
      if (!file || !settings || !preview) return;
      const skip = preview.items.filter((i) => !isTicked(i)).map((i) => i.row);
      setResult(await confirmImport(jwt, folderId, file, settings, preview.fingerprint, skip));
      setStep('result');
      onImported();
    }, text.maybe_saved);

  const back = (to: 'file' | 'match') => {
    setError(null);
    setStep(to);
  };

  const hasTitle = settings?.columns.some((c) => c.field === 'title');
  const hasOpenValues =
    columns !== null &&
    settings !== null &&
    settings.columns.some((c) => isChoice(c.field) && unmatchedValues(settings, columns.columns, c.field) > 0);

  const failedCsv = step === 'result' ? result?.failedCsv : step === 'preview' && !chosenCount && preview?.failedCsv;
  const steps = { file: text.step_file, match: text.step_match, preview: text.step_preview, result: text.finished };

  return (
    <Modal
      isOpen
      onOpenChange={(open) => !open && onClose()}
      size={step === 'file' ? 'lg' : '5xl'}
      scrollBehavior="inside"
      // a click beside it would lose the matching, and closing while it saves would lose the result
      isDismissable={false}
      isKeyboardDismissDisabled={isBusy}
      hideCloseButton={isBusy}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          {messages.importCases}
          <span className="text-sm font-normal text-default-500">
            {steps[step]}
            {folderName && step !== 'result' && ` · ${text.into.replace('{folder}', () => folderName)}`}
          </span>
        </ModalHeader>
        <ModalBody>
          {error && <Alert color="danger" className="shrink-0" title={error.reason} />}
          {step === 'file' && (
            <>
              <p className="text-sm text-default-500">
                {text.file_hint}{' '}
                <a href="/template/emts-import-template-v1.1.xlsx" download className="underline">
                  {messages.downloadTemplate}
                </a>
              </p>
              <label
                htmlFor="dropzone-file"
                className={`flex flex-col items-center justify-center w-full h-32 border-2 border-neutral-200 border-dashed rounded-lg bg-neutral-50 dark:bg-neutral-700 hover:bg-neutral-100 dark:border-neutral-600 dark:hover:border-neutral-500 dark:hover:bg-neutral-600 focus-within:ring-2 focus-within:ring-primary ${isDisabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event: DragEvent) => {
                  event.preventDefault();
                  if (!isDisabled && !isBusy) chooseFile(Array.from(event.dataTransfer.files));
                }}
              >
                <ArrowUpFromLine />
                <p className="mb-2 text-sm text-neutral-500 dark:text-neutral-400">
                  <span className="font-semibold">{messages.clickToUpload}</span>
                  <span>{messages.orDragAndDrop}</span>
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">{messages.maxFileSize}: 10 MB</p>
                <input
                  id="dropzone-file"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="sr-only"
                  disabled={isDisabled || isBusy}
                  onChange={(event: ChangeEvent<HTMLInputElement>) => {
                    const files = Array.from(event.target.files ?? []);
                    event.target.value = ''; // so the same file can be chosen again once fixed
                    if (files.length > 0) chooseFile(files);
                  }}
                />
              </label>
            </>
          )}
          {step === 'match' && columns && settings && (
            <ImportMatchStep
              columns={columns}
              settings={settings}
              onChange={setSettings}
              onSheet={(name) => file && loadColumns(file, name)}
              isDisabled={isBusy}
              choiceLabels={choiceLabels}
              messages={text}
            />
          )}
          {step === 'preview' && preview && (
            <ImportPreviewStep
              preview={preview}
              isTicked={isTicked}
              onTick={onTick}
              isDisabled={isBusy}
              choiceLabels={choiceLabels}
              messages={text}
              noChanges={messages.noChanges}
            />
          )}
          {step === 'result' && result && <ImportResultStep result={result} messages={text} />}
        </ModalBody>
        <ModalFooter className="items-center">
          {step === 'match' && (!hasTitle || hasOpenValues) && (
            <span className="text-sm text-danger">{hasTitle ? text.choose_values : text.no_title}</span>
          )}
          {failedCsv && file && (
            <Button size="sm" variant="bordered" onPress={() => saveCsv(failedCsv, file.name)}>
              {text.download_failed}
            </Button>
          )}
          {(step === 'file' || step === 'result') && (
            <Button size="sm" variant="light" isDisabled={isBusy} onPress={onClose}>
              {messages.close}
            </Button>
          )}
          {step === 'file' && isBusy && <Spinner size="sm" />}
          {step === 'file' && !isBusy && columns && (
            <Button size="sm" color="primary" onPress={() => back('match')}>
              {text.next}
            </Button>
          )}
          {step === 'match' && (
            <>
              <Button size="sm" variant="light" isDisabled={isBusy} onPress={() => back('file')}>
                {messages.back}
              </Button>
              <Button
                size="sm"
                color="primary"
                isLoading={isBusy}
                isDisabled={!hasTitle || hasOpenValues}
                onPress={showPreview}
              >
                {messages.preview}
              </Button>
            </>
          )}
          {step === 'preview' && (
            <>
              <Button size="sm" variant="light" isDisabled={isBusy} onPress={() => back('match')}>
                {messages.back}
              </Button>
              {error?.isStale ? (
                <Button size="sm" color="primary" onPress={showPreview}>
                  {text.preview_again}
                </Button>
              ) : (
                <Button size="sm" color="primary" isLoading={isBusy} isDisabled={chosenCount === 0} onPress={save}>
                  {text.import_count.replace('{count}', String(chosenCount))}
                </Button>
              )}
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
