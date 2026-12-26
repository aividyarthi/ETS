'use client';
import { useState, useEffect, useContext, useCallback } from 'react';
import {
  addToast,
  Badge,
  Button,
  ButtonGroup,
  Chip,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Switch,
} from '@heroui/react';
import {
  ChevronDown,
  Columns3,
  Copy,
  CopyPlus,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileUp,
  Filter,
  Forward,
  Pencil,
  Play,
  Plus,
  Trash,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import CreateRunPanel from '../../../runs/CreateRunPanel';
import CaseTable, { CaseAction, PICKABLE_COLUMNS } from './CaseTable';
import CaseMoveDialog from './CaseMoveDialog';
import BulkEditDialog from './BulkEditDialog';
import FolderSelect from './FolderSelect';
import { CaseNavContext } from './CasesLayoutClient';
import CaseImportDialog from './CaseImportDialog';
import TestCaseFilter from './TestCaseFilter';
import { loadTableSettings, saveTableSettings, TableSettings } from './caseTableSettings';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import { TokenContext } from '@/utils/TokenProvider';
import { isTooLong } from '@/config/selection';
import { fetchCaseTable, createCase, deleteCases, exportCases, cloneCases, moveCases } from '@/utils/caseControl';
import { CaseTableRowType, CasesMessages } from '@/types/case';
import { PriorityMessages } from '@/types/priority';
import { TestTypeMessages } from '@/types/testType';
import { TestRunCaseStatusMessages } from '@/types/status';
import { LocaleCodeType } from '@/types/locale';
import { CaseSelection, CreateRunMessages } from '@/types/run';
import { logError } from '@/utils/errorHandler';
import { parseQueryParam } from '@/utils/parseQueryParam';
import { emitCasesChanged, onMoveEvent } from '@/utils/testCaseMoveEvent';

const SETTINGS_KEY = 'cases';

type Props = {
  projectId: string;
  /** A folder id, or `all` for every case of the project. */
  folderId: string;
  activeCaseId: number | null;
  onOpen: (caseId: number) => void;
  onOrderChange: (ids: number[]) => void;
  refreshKey: number;
  messages: CasesMessages;
  priorityMessages: PriorityMessages;
  testTypeMessages: TestTypeMessages;
  runCaseStatusMessages: TestRunCaseStatusMessages;
  createRunMessages: CreateRunMessages;
  locale: LocaleCodeType;
};

export default function CasesPane({
  projectId,
  folderId,
  activeCaseId,
  onOpen,
  onOrderChange,
  refreshKey,
  messages,
  priorityMessages,
  testTypeMessages,
  runCaseStatusMessages,
  createRunMessages,
  locale,
}: Props) {
  const isAll = folderId === 'all';
  const [cases, setCases] = useState<CaseTableRowType[]>([]);
  const [settings, setSettings] = useState<TableSettings>({ groupByFolder: true, hiddenColumns: [] });
  const [selectedKeys, setSelectedKeys] = useState<Set<number>>(new Set());
  const [quickTitle, setQuickTitle] = useState('');
  // under All test cases, the folder new cases go to
  const [chosenFolderId, setChosenFolderId] = useState<number | undefined>(undefined);
  const targetFolderId = isAll ? chosenFolderId : Number(folderId);
  const nav = useContext(CaseNavContext);
  const [showFilter, setShowFilter] = useState(false);
  const [isDeleteConfirmDialogOpen, setIsDeleteConfirmDialogOpen] = useState(false);
  const [deleteCaseIds, setDeleteCaseIds] = useState<number[]>([]);
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);

  const context = useContext(TokenContext);
  const router = useRouter();
  const searchParams = useSearchParams();
  const isDisabled = !context.isProjectDeveloper(Number(projectId));

  const searchFilter = searchParams.get('search') || '';
  const priorityFilter = parseQueryParam(searchParams.get('priority'));
  const typeFilter = parseQueryParam(searchParams.get('type'));
  const tagFilter = parseQueryParam(searchParams.get('tag'));
  const activeFilterNum = (searchFilter ? 1 : 0) + priorityFilter.length + typeFilter.length + tagFilter.length;

  // read after mount: localStorage does not exist during the server render
  useEffect(() => setSettings(loadTableSettings(SETTINGS_KEY)), []);
  const changeSettings = (next: TableSettings) => {
    setSettings(next);
    saveTableSettings(SETTINGS_KEY, next);
  };

  const updateUrlParams = (updates: { search: string; priority: number[]; type: number[]; tag: number[] }) => {
    const params = new URLSearchParams(searchParams.toString());
    const set = (key: string, value: string) => (value ? params.set(key, value) : params.delete(key));
    set('search', updates.search);
    set('priority', updates.priority.join(','));
    set('type', updates.type.join(','));
    set('tag', updates.tag.join(','));
    router.push(`${window.location.pathname}?${params.toString()}`, { scroll: false });
  };

  const refreshCases = useCallback(async () => {
    if (!context.isSignedIn()) return;
    try {
      const data = await fetchCaseTable(context.token.access_token, projectId, folderId === 'all' ? null : folderId, {
        search: searchParams.get('search') || undefined,
        priority: parseQueryParam(searchParams.get('priority')),
        type: parseQueryParam(searchParams.get('type')),
        tag: parseQueryParam(searchParams.get('tag')),
      });
      setCases(data.cases);
    } catch (error: unknown) {
      logError('Error fetching cases:', error);
    }
  }, [context, projectId, folderId, searchParams]);

  useEffect(() => {
    refreshCases();
  }, [refreshCases, refreshKey]);

  const showActionFailed = (what: string, error: unknown) => {
    logError(what, error);
    addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
  };

  // a write changed the cases: reload the table and the tree's counts
  const changed = () => {
    refreshCases();
    emitCasesChanged();
  };

  const quickCreate = async () => {
    const title = quickTitle.trim();
    if (!title || isTooLong(title) || !targetFolderId) return;
    try {
      await createCase(context.token.access_token, String(targetFolderId), title, '');
      setQuickTitle('');
      changed();
    } catch (error: unknown) {
      showActionFailed('Error creating case', error);
    }
  };

  // into each case's own folder: the clone service takes one target folder per call
  const duplicate = async (ids: number[]) => {
    try {
      let rows = cases.filter((c) => ids.includes(c.id));
      if (rows.length < ids.length) {
        // a filter hides some of the selected cases: look their folders up in the whole project
        const all = await fetchCaseTable(context.token.access_token, projectId, null, {});
        rows = all.cases.filter((c) => ids.includes(c.id));
        if (rows.length < ids.length) throw new Error('Some cases not found');
      }
      const byFolder = new Map<number, number[]>();
      for (const row of rows) byFolder.set(row.folderId, [...(byFolder.get(row.folderId) ?? []), row.id]);
      for (const [target, group] of Array.from(byFolder)) {
        await cloneCases(context.token.access_token, group, target, Number(projectId));
      }
      addToast({ title: 'Success', color: 'success', description: messages.casesCloned });
      setSelectedKeys(new Set());
    } catch (error: unknown) {
      showActionFailed('Error cloning cases', error);
    }
    changed();
  };

  const closeDeleteConfirmDialog = () => {
    setIsDeleteConfirmDialogOpen(false);
    setDeleteCaseIds([]);
  };

  const askDelete = (ids: number[]) => {
    setDeleteCaseIds(ids);
    setIsDeleteConfirmDialogOpen(true);
  };

  const onConfirm = async () => {
    if (deleteCaseIds.length === 0) return;
    try {
      await deleteCases(context.token.access_token, deleteCaseIds, Number(projectId));
      setCases((prev) => prev.filter((entry) => !deleteCaseIds.includes(entry.id)));
      setSelectedKeys(new Set());
      emitCasesChanged();
      if (activeCaseId && deleteCaseIds.includes(activeCaseId)) nav?.close();
    } catch (error: unknown) {
      showActionFailed('Error deleting cases', error);
    }
    closeDeleteConfirmDialog();
  };

  const onExportCases = async (type: string) => {
    try {
      await exportCases(context.token.access_token, Number(folderId), type);
    } catch (error: unknown) {
      showActionFailed('Error exporting cases', error);
    }
  };

  // **************************************************************************
  // Copy to / Move to (a dialog), and move by dragging rows onto a folder
  // **************************************************************************
  const [moveMode, setMoveMode] = useState<'copy' | 'move' | null>(null);
  const [moveCaseIds, setMoveCaseIds] = useState<number[]>([]);
  const openMoveDialog = (mode: 'copy' | 'move', caseIds: number[]) => {
    setMoveCaseIds(caseIds);
    setMoveMode(mode);
  };

  const dropOnFolder = useCallback(
    async (caseIds: number[], folder: number) => {
      try {
        await moveCases(context.token.access_token, caseIds, folder, Number(projectId));
        addToast({ title: 'Success', color: 'success', description: messages.casesMoved });
        setSelectedKeys(new Set());
      } catch (error: unknown) {
        logError('Error moving cases', error);
        addToast({ title: 'Error', color: 'danger', description: context.toastMessages.actionFailed });
      }
      refreshCases();
      emitCasesChanged();
    },
    [context, projectId, messages.casesMoved, refreshCases]
  );
  useEffect(() => onMoveEvent((e) => dropOnFolder(e.detail.testCaseIds, e.detail.targetFolderId)), [dropOnFolder]);

  const onCaseAction = (action: CaseAction, caseId: number) => {
    if (action === 'delete') askDelete([caseId]);
    else if (action === 'duplicate') duplicate([caseId]);
    else openMoveDialog(action, [caseId]);
  };

  // **************************************************************************
  // Import cases
  // **************************************************************************
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);

  // **************************************************************************
  // Create test run: from the project, this folder (and subfolders), the selected or the shown cases
  // **************************************************************************
  const [runChoice, setRunChoice] = useState<{ selection: CaseSelection; count: number | null; label: string } | null>(
    null
  );
  // counts come from the table, so only while no filter hides cases
  const fullTable = activeFilterNum === 0;
  const runOptions = {
    project: {
      selection: { kind: 'project' } as const,
      count: isAll && fullTable ? cases.length : null,
      label: createRunMessages.allCasesInProject,
    },
    folder: {
      selection: { kind: 'folder', folderId: Number(folderId), subfolders: false } as const,
      count: fullTable ? cases.filter((c) => c.folderId === Number(folderId)).length : null,
      label: createRunMessages.thisFolderOnly,
    },
    subfolders: {
      selection: { kind: 'folder', folderId: Number(folderId), subfolders: true } as const,
      count: fullTable ? cases.length : null,
      label: createRunMessages.thisFolderAndSubfolders,
    },
    selected: {
      selection: { kind: 'cases', caseIds: Array.from(selectedKeys) } as const,
      count: selectedKeys.size,
      label: createRunMessages.selectedCases,
    },
  };
  // the main button takes what the table shows
  const defaultRunChoice = () => {
    if (selectedKeys.size > 0) return runOptions.selected;
    if (activeFilterNum > 0) {
      return {
        selection: { kind: 'cases', caseIds: cases.map((c) => c.id) } as const,
        count: cases.length,
        label: createRunMessages.shownCases,
      };
    }
    return isAll ? runOptions.project : runOptions.subfolders;
  };
  const canCreateRun = context.isProjectReporter(Number(projectId));

  const columnLabels: Record<(typeof PICKABLE_COLUMNS)[number], string> = {
    owner: messages.owner,
    priority: messages.priority,
    type: messages.type,
    tags: messages.tags,
    lastResult: messages.lastResult,
    lastRun: messages.lastRun,
  };

  return (
    <>
      <div className="border-b w-full">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <div className="flex items-center gap-2">
            <h1 className="font-semibold">{messages.testCaseList}</h1>
            <Chip size="sm" variant="flat">
              {cases.length}
            </Chip>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedKeys.size > 0 && (
              <>
                <span className="text-sm text-default-500">
                  {selectedKeys.size} {messages.selected}
                </span>
                <Button
                  startContent={<Pencil size={16} />}
                  size="sm"
                  variant="bordered"
                  isDisabled={isDisabled}
                  onPress={() => setIsBulkEditOpen(true)}
                >
                  {messages.edit}
                </Button>
                <Button
                  startContent={<CopyPlus size={16} />}
                  size="sm"
                  variant="bordered"
                  isDisabled={isDisabled}
                  onPress={() => duplicate(Array.from(selectedKeys))}
                >
                  {messages.duplicate}
                </Button>
                <Button
                  startContent={<Copy size={16} />}
                  size="sm"
                  variant="bordered"
                  isDisabled={isDisabled}
                  onPress={() => openMoveDialog('copy', Array.from(selectedKeys))}
                >
                  {messages.copyTo}
                </Button>
                <Button
                  startContent={<Forward size={16} />}
                  size="sm"
                  variant="bordered"
                  isDisabled={isDisabled}
                  onPress={() => openMoveDialog('move', Array.from(selectedKeys))}
                >
                  {messages.moveTo}
                </Button>
              </>
            )}
            {selectedKeys.size > 0 && (
              <Button
                startContent={<Trash size={16} />}
                size="sm"
                variant="bordered"
                isDisabled={isDisabled}
                color="danger"
                onPress={() => askDelete(Array.from(selectedKeys))}
              >
                {messages.delete}
              </Button>
            )}
            <Switch
              size="sm"
              isSelected={settings.groupByFolder}
              onValueChange={(groupByFolder) => changeSettings({ ...settings, groupByFolder })}
            >
              {messages.groupByFolder}
            </Switch>
            <Dropdown>
              <DropdownTrigger>
                <Button size="sm" variant="bordered" startContent={<Columns3 size={16} />}>
                  {messages.columns}
                </Button>
              </DropdownTrigger>
              <DropdownMenu
                aria-label={messages.columns}
                closeOnSelect={false}
                selectionMode="multiple"
                selectedKeys={new Set(PICKABLE_COLUMNS.filter((c) => !settings.hiddenColumns.includes(c)))}
                onSelectionChange={(keys) => {
                  const shown = keys === 'all' ? [...PICKABLE_COLUMNS] : Array.from(keys).map(String);
                  changeSettings({ ...settings, hiddenColumns: PICKABLE_COLUMNS.filter((c) => !shown.includes(c)) });
                }}
              >
                {PICKABLE_COLUMNS.map((c) => (
                  <DropdownItem key={c}>{columnLabels[c]}</DropdownItem>
                ))}
              </DropdownMenu>
            </Dropdown>
            <Popover placement="bottom" isOpen={showFilter} onOpenChange={(open) => setShowFilter(open)}>
              <Badge
                color="danger"
                content={activeFilterNum}
                isInvisible={activeFilterNum === 0}
                shape="circle"
                placement="top-left"
              >
                <PopoverTrigger>
                  <Button
                    startContent={<Filter size={16} />}
                    endContent={<ChevronDown size={16} />}
                    size="sm"
                    variant="bordered"
                  >
                    {messages.filter}
                  </Button>
                </PopoverTrigger>
              </Badge>
              <PopoverContent>
                <TestCaseFilter
                  messages={messages}
                  priorityMessages={priorityMessages}
                  testTypeMessages={testTypeMessages}
                  activeSearchFilter={searchFilter}
                  activePriorityFilters={priorityFilter}
                  activeTypeFilters={typeFilter}
                  activeTagFilters={tagFilter}
                  projectId={projectId}
                  onFilterChange={(search, priority, type, tag) => {
                    setShowFilter(false);
                    updateUrlParams({ search, priority, type, tag });
                  }}
                />
              </PopoverContent>
            </Popover>
            <Dropdown isDisabled={isAll}>
              <DropdownTrigger>
                <Button
                  size="sm"
                  variant="bordered"
                  isDisabled={isAll}
                  startContent={<FileDown size={16} />}
                  endContent={<ChevronDown size={16} />}
                >
                  {messages.export}
                </Button>
              </DropdownTrigger>
              <DropdownMenu aria-label="Export options">
                <DropdownItem key="json" startContent={<FileJson size={16} />} onPress={() => onExportCases('json')}>
                  json
                </DropdownItem>
                <DropdownItem
                  key="csv"
                  startContent={<FileSpreadsheet size={16} />}
                  onPress={() => onExportCases('csv')}
                >
                  csv
                </DropdownItem>
              </DropdownMenu>
            </Dropdown>
            <Button
              startContent={<FileUp size={16} />}
              size="sm"
              variant="bordered"
              isDisabled={isAll || isDisabled}
              onPress={() => setIsImportDialogOpen(true)}
            >
              {messages.import}
            </Button>
            <ButtonGroup size="sm" variant="bordered" isDisabled={!canCreateRun}>
              <Button startContent={<Play size={16} />} onPress={() => setRunChoice(defaultRunChoice())}>
                {createRunMessages.createTestRun}
              </Button>
              <Dropdown placement="bottom-end">
                <DropdownTrigger>
                  <Button isIconOnly aria-label={createRunMessages.createTestRun}>
                    <ChevronDown size={16} />
                  </Button>
                </DropdownTrigger>
                <DropdownMenu
                  aria-label={createRunMessages.createTestRun}
                  disabledKeys={[
                    ...(isAll ? ['folder', 'subfolders'] : []),
                    ...(selectedKeys.size ? [] : ['selected']),
                  ]}
                  onAction={(key) => setRunChoice(runOptions[key as keyof typeof runOptions])}
                >
                  <DropdownItem key="project">{createRunMessages.allCasesInProject}</DropdownItem>
                  <DropdownItem key="folder">{createRunMessages.thisFolderOnly}</DropdownItem>
                  <DropdownItem key="subfolders">{createRunMessages.thisFolderAndSubfolders}</DropdownItem>
                  <DropdownItem key="selected">{createRunMessages.selectedCases}</DropdownItem>
                </DropdownMenu>
              </Dropdown>
            </ButtonGroup>
            <Button
              startContent={<Plus size={16} />}
              size="sm"
              isDisabled={isDisabled || !targetFolderId}
              color="primary"
              onPress={() => targetFolderId && nav?.create(targetFolderId)}
            >
              {messages.newTestCase}
            </Button>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 px-3 py-2 border-b">
        {isAll && (
          <FolderSelect
            label={messages.chooseFolder}
            value={chosenFolderId}
            onChange={setChosenFolderId}
            className="max-w-56"
          />
        )}
        <Input
          size="sm"
          aria-label={messages.quickCreate}
          placeholder={messages.quickCreate}
          startContent={<Plus size={16} className="text-default-400" />}
          value={quickTitle}
          isInvalid={isTooLong(quickTitle.trim())}
          errorMessage={messages.tooLong}
          isDisabled={isDisabled || !targetFolderId}
          onValueChange={setQuickTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') quickCreate();
          }}
        />
      </div>

      <CaseTable
        projectId={projectId}
        rows={cases}
        groupByFolder={settings.groupByFolder}
        hiddenColumns={settings.hiddenColumns}
        selectedKeys={selectedKeys}
        onSelectionChange={setSelectedKeys}
        activeCaseId={activeCaseId}
        onOpen={onOpen}
        onOrderChange={onOrderChange}
        onCaseAction={onCaseAction}
        isDisabled={isDisabled}
        searchTerm={searchFilter}
        messages={messages}
        priorityMessages={priorityMessages}
        testTypeMessages={testTypeMessages}
        runCaseStatusMessages={runCaseStatusMessages}
        locale={locale}
      />

      <CaseMoveDialog
        mode={moveMode}
        testCaseIds={moveCaseIds}
        projectId={projectId}
        isDisabled={isDisabled}
        onCancel={() => setMoveMode(null)}
        onDone={() => {
          setSelectedKeys(new Set());
          changed();
        }}
        messages={messages}
        token={context.token.access_token}
      />

      <BulkEditDialog
        isOpen={isBulkEditOpen}
        projectId={projectId}
        caseIds={Array.from(selectedKeys)}
        rows={cases.filter((c) => selectedKeys.has(c.id))}
        onClose={() => setIsBulkEditOpen(false)}
        onDone={() => {
          setSelectedKeys(new Set());
          changed();
        }}
        messages={messages}
        priorityMessages={priorityMessages}
        testTypeMessages={testTypeMessages}
      />

      {!isAll && isImportDialogOpen && (
        <CaseImportDialog
          projectId={projectId}
          folderId={Number(folderId)}
          isDisabled={isDisabled}
          onImported={changed}
          onClose={() => {
            setIsImportDialogOpen(false);
            // an import whose answer was lost may still have saved its cases
            changed();
          }}
          messages={messages}
          priorityMessages={priorityMessages}
          testTypeMessages={testTypeMessages}
        />
      )}

      {runChoice && (
        <CreateRunPanel
          projectId={projectId}
          selection={runChoice.selection}
          caseCount={runChoice.count}
          scopeLabel={runChoice.label}
          open
          onClose={() => setRunChoice(null)}
          messages={createRunMessages}
          locale={locale}
        />
      )}

      <DeleteConfirmDialog
        isOpen={isDeleteConfirmDialogOpen}
        onCancel={closeDeleteConfirmDialog}
        onConfirm={onConfirm}
        closeText={messages.close}
        confirmText={messages.areYouSure}
        deleteText={messages.delete}
      />
    </>
  );
}
