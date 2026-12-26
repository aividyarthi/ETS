'use client';
import { useEffect, useState, useContext } from 'react';
import { Button } from '@heroui/react';
import { Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import RunsTable from './RunsTable';
import RunDialog from './RunDialog';
import ExportRunsDialog from './ExportRunsDialog';
import { fetchRuns, createRun, updateRun, deleteRun } from './runsControl';
import { RunType, RunsMessages } from '@/types/run';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import { TokenContext } from '@/utils/TokenProvider';
import { LocaleCodeType } from '@/types/locale';
import { useRouter } from '@/src/i18n/routing';
import { logError } from '@/utils/errorHandler';

type Props = {
  projectId: string;
  locale: LocaleCodeType;
  messages: RunsMessages;
};

const defaultRun = {
  id: 0,
  number: 0,
  name: 'Untitled Run',
  configurations: 0,
  description: '',
  state: 0,
  projectId: 0,
  planId: null,
  createdAt: '',
  updatedAt: '',
};

export default function RunsPage({ projectId, locale, messages }: Props) {
  const context = useContext(TokenContext);
  const [runs, setRuns] = useState<RunType[]>([]);

  // run dialog
  const [isRunDialogOpen, setIsRunDialogOpen] = useState(false);
  const [editingRun, setEditingRun] = useState<RunType | null>(null);
  const openDialogForCreate = () => {
    setIsRunDialogOpen(true);
    setEditingRun(defaultRun);
  };

  const closeDialog = () => {
    setIsRunDialogOpen(false);
    setEditingRun(null);
  };

  const [isExportOpen, setIsExportOpen] = useState(false);

  // the buttons on the project's home open a dialog here; the address is cleaned, so a reload does not open it again
  const router = useRouter();
  const open = useSearchParams().get('open');
  const canCreate = context.isProjectReporter(Number(projectId));
  useEffect(() => {
    if (open === 'export') setIsExportOpen(true);
    else if (open === 'new' && canCreate) openDialogForCreate();
    else return;
    router.replace(`/projects/${projectId}/runs`);
  }, [open, canCreate, router, projectId]);

  // delete confirm dialog
  const [isDeleteConfirmDialogOpen, setIsDeleteConfirmDialogOpen] = useState(false);
  const [deleteRunId, setDeleteRunId] = useState<number | null>(null);
  const closeDeleteConfirmDialog = () => {
    setIsDeleteConfirmDialogOpen(false);
    setDeleteRunId(null);
  };

  useEffect(() => {
    async function fetchDataEffect() {
      if (!context.isSignedIn()) {
        return;
      }

      try {
        const data = await fetchRuns(context.token.access_token, Number(projectId));
        setRuns(data);
      } catch (error: unknown) {
        logError('Error fetching runs', error);
      }
    }

    fetchDataEffect();
  }, [context, projectId]);

  const onSubmit = async (name: string, description: string) => {
    if (editingRun && editingRun.createdAt) {
      const updatedRun: RunType = await updateRun(context.token.access_token, editingRun);
      const updatedRuns = runs.map((run) => (run.id === updatedRun.id ? updatedRun : run));
      setRuns(updatedRuns);
    } else {
      const newRun = await createRun(context.token.access_token, Number(projectId), name, description);
      setRuns([...runs, newRun]);
    }
    closeDialog();
  };

  const onDeleteClick = (runId: number) => {
    setDeleteRunId(runId);
    setIsDeleteConfirmDialogOpen(true);
  };

  const onConfirm = async () => {
    if (deleteRunId) {
      await deleteRun(context.token.access_token, deleteRunId);
      setRuns(runs.filter((run) => run.id !== deleteRunId));
      closeDeleteConfirmDialog();
    }
  };

  return (
    <div className="container mx-auto max-w-3xl pt-6 px-6 grow">
      <div className="w-full p-3 flex items-center justify-between">
        <h3 className="font-bold">{messages.runList}</h3>
        <div className="flex gap-2">
          <Button size="sm" variant="bordered" onPress={() => setIsExportOpen(true)}>
            {messages.exportList}
          </Button>
          <Button
            startContent={<Plus size={16} />}
            size="sm"
            isDisabled={!context.isProjectReporter(Number(projectId))}
            color="primary"
            onPress={openDialogForCreate}
          >
            {messages.newRun}
          </Button>
        </div>
      </div>

      <RunsTable
        projectId={projectId}
        isDisabled={!context.isProjectReporter(Number(projectId))}
        runs={runs}
        onDeleteRun={onDeleteClick}
        messages={messages}
        locale={locale}
      />

      <RunDialog
        isOpen={isRunDialogOpen}
        editingRun={editingRun}
        onCancel={closeDialog}
        onSubmit={onSubmit}
        messages={messages}
      />

      {isExportOpen && (
        <ExportRunsDialog projectId={projectId} onClose={() => setIsExportOpen(false)} messages={messages} />
      )}

      <DeleteConfirmDialog
        isOpen={isDeleteConfirmDialogOpen}
        onCancel={closeDeleteConfirmDialog}
        onConfirm={onConfirm}
        closeText={messages.close}
        confirmText={messages.areYouSure}
        deleteText={messages.delete}
      />
    </div>
  );
}
