'use client';
import { useEffect, useState, useContext } from 'react';
import { Button, Chip, Input, Select, SelectItem, SortDescriptor, Tab, Tabs } from '@heroui/react';
import { Plus, Search } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useCrumbs, useItemRef } from '../ProjectKeyProvider';
import RunsTable from './RunsTable';
import RunDialog from './RunDialog';
import ExportRunsDialog from './ExportRunsDialog';
import { fetchRuns, createRun, updateRun, deleteRun } from './runsControl';
import { RunType, RunsMessages } from '@/types/run';
import { RunStatusMessages, TestRunCaseStatusMessages } from '@/types/status';
import type { RunStats } from '@/types/stats';
import { fetchRunStats } from '@/utils/statsControl';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import PageHeader from '@/components/PageHeader';
import { tabsLook } from '@/components/tableLook';
import { RUN_STATE_CHOICES, testRunStatus } from '@/config/selection';
import { filterRuns, type RunSort } from '@/utils/filterRuns';
import { TokenContext } from '@/utils/TokenProvider';
import { LocaleCodeType } from '@/types/locale';
import { useRouter } from '@/src/i18n/routing';
import { logError } from '@/utils/errorHandler';

type Props = {
  projectId: string;
  locale: LocaleCodeType;
  messages: RunsMessages;
  runStatusMessages: RunStatusMessages;
  testRunCaseStatusMessages: TestRunCaseStatusMessages;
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

export default function RunsPage({ projectId, locale, messages, runStatusMessages, testRunCaseStatusMessages }: Props) {
  const context = useContext(TokenContext);
  const [runs, setRuns] = useState<RunType[]>([]);

  const itemRef = useItemRef();
  const crumbs = useCrumbs({ label: messages.runList });
  const [text, setText] = useState('');
  const [tab, setTab] = useState('all');
  const [sort, setSort] = useState<RunSort>('newest');
  // an order chosen on a column head wins until one is picked in the sort box
  const [headSort, setHeadSort] = useState<SortDescriptor>();
  const countOf = (state: number) => runs.filter((run) => run.state === state).length;
  // closed (5) is retired: its tab shows only while such a run exists
  const states = [...RUN_STATE_CHOICES, 4, ...(countOf(5) ? [5] : [])];
  const shownTab = states.some((state) => String(state) === tab) ? tab : 'all';
  const shown = filterRuns(runs, { text, state: shownTab === 'all' ? null : Number(shownTab), sort }, (number) =>
    itemRef('TR', number)
  );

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

  // undefined: not there yet or failed, and then no number shows
  const [stats, setStats] = useState<Map<number, RunStats>>();
  useEffect(() => {
    if (!context.isSignedIn() || runs.length === 0) return;
    let isStale = false;
    fetchRunStats(context.token.access_token, Number(projectId)).then(
      (answer) => !isStale && setStats(answer),
      (error: unknown) => {
        if (isStale) return;
        setStats(undefined);
        logError('Error fetching run numbers', error);
      }
    );
    return () => {
      isStale = true;
    };
  }, [context, projectId, runs]);

  const onSubmit = async (name: string, description: string) => {
    if (editingRun && editingRun.createdAt) {
      const updatedRun: RunType = await updateRun(context.token.access_token, editingRun);
      const updatedRuns = runs.map((run) => (run.id === updatedRun.id ? updatedRun : run));
      setRuns(updatedRuns);
    } else {
      const newRun = await createRun(context.token.access_token, Number(projectId), name, description);
      setRuns([...runs, newRun]);
      // or a filter could hide it, as if nothing had happened
      setText('');
      setTab('all');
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
    <div className="mx-auto w-full max-w-6xl grow px-6 pt-6 pb-10">
      <PageHeader
        title={messages.runList}
        crumbs={crumbs}
        chip={
          <Chip size="sm" variant="flat">
            {shown.length}
          </Chip>
        }
        actions={
          <>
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
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input
          size="sm"
          className="w-full sm:w-64"
          aria-label={messages.searchRuns}
          placeholder={messages.searchRuns}
          startContent={<Search size={14} />}
          value={text}
          onValueChange={setText}
          isClearable
          onClear={() => setText('')}
        />
        <Tabs
          size="sm"
          classNames={tabsLook}
          className="max-w-full lg:ms-auto"
          aria-label={messages.status}
          selectedKey={shownTab}
          onSelectionChange={(key) => setTab(String(key))}
        >
          {[
            <Tab key="all" title={`${messages.all} (${runs.length})`} />,
            ...states.map((state) => (
              <Tab key={state} title={`${runStatusMessages[testRunStatus[state].uid]} (${countOf(state)})`} />
            )),
          ]}
        </Tabs>
        <Select
          size="sm"
          className="w-40"
          aria-label={messages.sortBy}
          disallowEmptySelection
          placeholder={messages.sortBy}
          selectedKeys={headSort ? [] : [sort]}
          onSelectionChange={(keys) => {
            setSort(Array.from(keys)[0] as RunSort);
            setHeadSort(undefined);
          }}
        >
          <SelectItem key="newest">{messages.sortNewest}</SelectItem>
          <SelectItem key="oldest">{messages.sortOldest}</SelectItem>
          <SelectItem key="name">{messages.sortName}</SelectItem>
        </Select>
      </div>

      <RunsTable
        projectId={projectId}
        isDisabled={!context.isProjectReporter(Number(projectId))}
        runs={shown}
        stats={stats}
        sortDescriptor={headSort}
        onSortChange={setHeadSort}
        runStatusMessages={runStatusMessages}
        testRunCaseStatusMessages={testRunCaseStatusMessages}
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
