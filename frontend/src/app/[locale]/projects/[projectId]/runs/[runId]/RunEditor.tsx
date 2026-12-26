'use client';
import { useState, useEffect, useContext, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import {
  Button,
  Input,
  Textarea,
  Select,
  SelectItem,
  Tooltip,
  Card,
  CardBody,
  Selection,
  DropdownTrigger,
  Dropdown,
  DropdownMenu,
  DropdownItem,
  addToast,
  Badge,
  Chip,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@heroui/react';
import {
  Save,
  ArrowLeft,
  ChevronDown,
  CopyPlus,
  CopyMinus,
  RotateCw,
  FileArchive,
  FileDown,
  FileSpreadsheet,
  FileCode,
  FileJson,
  FileText,
  ChevronRight,
  Folder,
  Filter,
  ListPlus,
  Undo2,
  Trash2,
  CircleCheckBig,
  Play,
  UserCheck,
  PanelLeftOpen,
  PanelLeftClose,
  Ellipsis,
  Repeat,
  ShieldCheck,
  LockOpen,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { NodeApi, Tree } from 'react-arborist';
import { useItemRef } from '../../ProjectKeyProvider';
import {
  fetchRun,
  updateRun,
  updateRunCases,
  fetchProjectCases,
  includeExcludeTestCases,
  setRunCaseResults,
  exportRun,
  openRunReport,
  assignRunCases,
  fetchProjectMembersForRun,
  fetchSignOff,
} from '../runsControl';
import { fetchFolders } from '../../folders/foldersControl';
import RunProgressChart from './RunPregressDonutChart';
import AssigneePicker from './AssigneePicker';
import RunCaseStatus from './RunCaseStatus';
import TestRunFilter from './TestRunFilter';
import RunCasePanel from './RunCasePanel';
import RerunDialog from './RerunDialog';
import SignOffDialog from './SignOffDialog';
import ReopenDialog from './ReopenDialog';
import ResizablePanes from '@/components/ResizablePane';
import DeleteConfirmDialog from '@/components/DeleteConfirmDialog';
import { Link, NextUiLinkClasses, useRouter } from '@/src/i18n/routing';
import { RESULT_ORDER, RUN_STATE_CHOICES, isTooLong, testRunCaseStatus, testRunStatus } from '@/config/selection';
import { RunType, RunStatusCountType, RunMessages, FrozenCaseType } from '@/types/run';
import { LocaleCodeType } from '@/types/locale';
import { CaseType, RunCaseType } from '@/types/case';
import { FolderType, TreeNodeData } from '@/types/folder';
import { TokenContext } from '@/utils/TokenProvider';
import { useFormGuard } from '@/utils/formGuard';
import { PriorityMessages } from '@/types/priority';
import { RunStatusMessages, TestRunCaseStatusMessages } from '@/types/status';
import { TestTypeMessages } from '@/types/testType';
import { MemberType } from '@/types/user';
import { logError } from '@/utils/errorHandler';
import TreeItem from '@/components/TreeItem';
import History from '@/components/History';
import type { HistoryMessages } from '@/types/audit';
import type { CommentMessages } from '@/types/comment';
import type { AttachmentMessages } from '@/types/attachment';
import { buildFolderTree } from '@/utils/buildFolderTree';

// not on the server: the table's tick column gets a random key, which the browser's would not match
const TestCaseSelector = dynamic(() => import('./TestCaseSelector'), { ssr: false });

const defaultTestRun = {
  id: 0,
  number: 0,
  name: '',
  configurations: 0,
  description: '',
  state: 0,
  projectId: 0,
  planId: null,
  createdAt: '',
  updatedAt: '',
};

type Props = {
  projectId: string;
  runId: string;
  messages: RunMessages;
  runStatusMessages: RunStatusMessages;
  testRunCaseStatusMessages: TestRunCaseStatusMessages;
  priorityMessages: PriorityMessages;
  testTypeMessages: TestTypeMessages;
  commentMessages: CommentMessages;
  attachmentMessages: AttachmentMessages;
  historyMessages: HistoryMessages;
  locale: string;
};

const DELETED_FOLDERS = 'deleted-folders';

export default function RunEditor({
  projectId,
  runId,
  messages,
  runStatusMessages,
  testRunCaseStatusMessages,
  priorityMessages,
  testTypeMessages,
  commentMessages,
  attachmentMessages,
  historyMessages,
  locale,
}: Props) {
  const tokenContext = useContext(TokenContext);
  const itemRef = useItemRef();
  const { theme } = useTheme();
  const [savedRun, setSavedRun] = useState<RunType>(defaultTestRun);
  // unsaved fields, kept apart so reloading the run (after every result) doesn't drop them
  const [edits, setEdits] = useState<Partial<RunType>>({});
  const latestEdits = useRef(edits);
  latestEdits.current = edits;
  const testRun: RunType = { ...savedRun, ...edits };
  const [treeData, setTreeData] = useState<TreeNodeData[]>([]);
  const [folderIds, setFolderIds] = useState<Set<string>>(new Set());
  const [runStatusCounts, setRunStatusCounts] = useState<RunStatusCountType[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<Selection>(new Set([]));
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [testCases, setTestCases] = useState<CaseType[]>([]);
  const [filteredTestCases, setFilteredTestCases] = useState<CaseType[]>([]);
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<number[]>([]);
  const [tagFilter, setTagFilter] = useState<number[]>([]);
  const [assigneeFilter, setAssigneeFilter] = useState<string>('');
  const [members, setMembers] = useState<MemberType[]>([]);
  const [view, setView] = useState<'run' | 'add'>('run');
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);
  // the table's current order (folder, filters, sort): Prev/Next and Execute run walk it
  const [orderedIds, setOrderedIds] = useState<number[]>([]);
  const [showTree, setShowTree] = useState(true);
  const [isRerunOpen, setIsRerunOpen] = useState(false);
  const [rerunOfName, setRerunOfName] = useState<string | null>(null);
  const [isSignOffOpen, setIsSignOffOpen] = useState(false);
  const [isReopenOpen, setIsReopenOpen] = useState(false);
  const [isPreparingEvidence, setIsPreparingEvidence] = useState(false);
  const [frozenCases, setFrozenCases] = useState<FrozenCaseType[]>([]);
  const router = useRouter();
  const searchParams = useSearchParams();
  const openCaseId = Number(searchParams.get('case')) || null;
  const isManager = tokenContext.isProjectManager(Number(projectId));
  const isReporter = tokenContext.isProjectReporter(Number(projectId));
  const canSign = isManager || tokenContext.isAdmin();
  const locked = testRun.state === 4;

  // the run view lists saved run cases only; unsaved additions show in the Add cases view
  const isInRun = (testCase: CaseType) => {
    const rc = testCase.RunCases?.[0];
    return !!rc && rc.id > 0 && rc.editState !== 'deleted';
  };

  // not show warning when navigating to test case detail page
  useFormGuard(isDirty, messages.areYouSureLeave, [`/projects/${projectId}/runs/${runId}\\?case=\\d+`]);

  const fetchRunAndStatusCount = async () => {
    const { run, planNumber, signOff, statusCounts } = await fetchRun(tokenContext.token.access_token, Number(runId));
    setSavedRun({ ...run, planNumber, signOff });
    if (run.state === 4) setEdits({}); // signed off, maybe by someone else: nothing can be saved any more
    setRunStatusCounts(statusCounts);
  };

  // the source run's name for the "Re-run of" link; a run we can't load shows no link
  useEffect(() => {
    if (!testRun.rerunOfRunId) return;
    fetchRun(tokenContext.token.access_token, testRun.rerunOfRunId)
      .then(({ run }) => setRerunOfName(run.name))
      .catch((error: unknown) => logError('Error fetching source run', error));
  }, [testRun.rerunOfRunId, tokenContext.token.access_token]);

  // the side panel of a signed-off run shows the cases as they were signed off
  const signOffId = locked ? testRun.signOff?.id : undefined;
  useEffect(() => {
    setFrozenCases([]);
    if (!signOffId) return;
    fetchSignOff(tokenContext.token.access_token, Number(runId))
      .then((signOff) => setFrozenCases(signOff.payload.cases))
      .catch((error: unknown) => logError('Error fetching sign-off', error));
  }, [signOffId, runId, tokenContext.token.access_token]);

  const handleExport = async (type: 'xlsx' | 'xml' | 'json' | 'csv' | 'zip') => {
    try {
      await exportRun(tokenContext.token.access_token, Number(testRun.id), type);
    } catch (error: unknown) {
      logError('Error exporting run', error);
      addToast({ title: 'Error', color: 'danger', description: tokenContext.toastMessages.actionFailed });
    }
  };

  const handleEvidence = async () => {
    setIsPreparingEvidence(true);
    await handleExport('zip');
    setIsPreparingEvidence(false);
  };

  const handleReport = async () => {
    try {
      await openRunReport(tokenContext.token.access_token, Number(testRun.id));
    } catch (error: unknown) {
      logError('Error opening run report', error);
      addToast({ title: 'Error', color: 'danger', description: tokenContext.toastMessages.actionFailed });
    }
  };

  const initTestCases = async (search?: string, status?: string[], tag?: string[], assignee?: string) => {
    const casesData = await fetchProjectCases(
      tokenContext.token.access_token,
      Number(projectId),
      Number(runId),
      search,
      status,
      tag,
      assignee
    );
    casesData.forEach((testCase: CaseType) => {
      if (testCase.RunCases && testCase.RunCases.length > 0) {
        testCase.RunCases[0].editState = 'notChanged';
      }
    });
    setTestCases(casesData);
    return casesData as CaseType[];
  };

  const isSignedIn = tokenContext.isSignedIn();
  useEffect(() => {
    if (!isSignedIn) return;

    async function fetchDataEffect() {
      if (!tokenContext.isSignedIn()) {
        return;
      }

      try {
        await fetchRunAndStatusCount();
        const foldersData = await fetchFolders(tokenContext.token.access_token, Number(projectId));
        const tree = buildFolderTree(foldersData);
        setTreeData(tree);
        setFolderIds(new Set(foldersData.map((folder: FolderType) => folder.id.toString())));
        // open on the linked case's folder, else the first that holds cases of this run, so the table isn't empty
        const inRun = (await initTestCases()).filter(isInRun);
        const linked = inRun.find((c) => c.id === openCaseId);
        const shown = linked ? [linked] : inRun;
        const first = foldersData.find((folder: FolderType) => shown.some((c) => c.folderId === folder.id));
        if (!first && inRun.length > 0) setSelectedFolderId(DELETED_FOLDERS);
        else setSelectedFolderId((first ?? foldersData[0])?.id.toString() ?? null);
        const membersData = await fetchProjectMembersForRun(tokenContext.token.access_token, projectId);
        setMembers(membersData || []);
      } catch (error: unknown) {
        logError('Error fetching run data', error);
      }
    }

    fetchDataEffect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn]);

  useEffect(() => {
    function onFilter() {
      if (selectedFolderId) {
        try {
          const filteredData = testCases.filter(
            (testCase) =>
              (view === 'add' || isInRun(testCase)) &&
              (selectedFolderId === DELETED_FOLDERS
                ? !folderIds.has(testCase.folderId.toString())
                : testCase.folderId.toString() === selectedFolderId)
          );
          setFilteredTestCases(filteredData);
        } catch (error: unknown) {
          logError('Error filtering test cases', error);
        }
      }
    }

    onFilter();
  }, [selectedFolderId, testCases, folderIds, view]);

  // Cases of this run whose folder was deleted are listed under one extra tree entry, so their results stay reachable.
  const hasDeletedFolders = testCases.some((c) => !folderIds.has(c.folderId.toString()));
  const treeWithDeleted: TreeNodeData[] = hasDeletedFolders
    ? [
        ...treeData,
        {
          id: DELETED_FOLDERS,
          name: messages.deletedFolders,
          detail: '',
          parentFolderId: null,
          projectId: Number(projectId),
          folderData: {} as FolderType,
        },
      ]
    : treeData;

  // a signed-off run still names assignees who have left the project, as they were at sign-off
  const people = [...members];
  for (const { assignee } of frozenCases) {
    if (!assignee || people.some((m) => m.User?.id === assignee.id)) continue;
    people.push({ userId: assignee.id, User: { id: assignee.id, username: assignee.label } } as MemberType);
  }

  const jwt = tokenContext.token.access_token;
  const selectedCaseIds = () =>
    selectedKeys === 'all' ? filteredTestCases.map((item) => item.id) : Array.from(selectedKeys).map(Number);
  const selectedRunCaseIds = () =>
    selectedCaseIds()
      .map((caseId) => testCases.find((t) => t.id === caseId)?.RunCases?.[0]?.id)
      .filter((id): id is number => typeof id === 'number' && id > 0);
  // Defer clearing selection so an open dropdown finishes closing before the bulk bar unmounts
  const clearSelection = () => setTimeout(() => setSelectedKeys(new Set([])), 0);

  const reloadCases = async () => {
    const assignee = assigneeFilter === 'me' ? String(tokenContext.token.user?.id ?? '') : assigneeFilter;
    await initTestCases(searchFilter, statusFilter.map(String), tagFilter.map(String), assignee || undefined);
    await fetchRunAndStatusCount();
  };

  const mergeRunCases = (rows: RunCaseType[], change: (row: RunCaseType) => Partial<RunCaseType>) =>
    setTestCases((current) =>
      current.map((tc) => {
        const rc = tc.RunCases?.[0];
        const row = rc && rows.find((r) => r.id === rc.id);
        return rc && row ? { ...tc, RunCases: [{ ...rc, ...change(row) }] } : tc;
      })
    );

  /** Says why a change was refused if the run was signed off meanwhile, and shows it locked. */
  const refusedByLock = async () => {
    try {
      const { run } = await fetchRun(jwt, Number(runId));
      if (run.state !== 4) return false;
    } catch (error: unknown) {
      logError('Error fetching run', error);
      return false;
    }
    addToast({ title: 'Error', color: 'danger', description: messages.lockedHint });
    await reloadAfterLockChange();
    return true;
  };

  const actionFailed = async (
    what: string,
    error: unknown,
    description: string = tokenContext.toastMessages.actionFailed
  ) => {
    logError(what, error);
    if (await refusedByLock()) return;
    addToast({ title: 'Error', color: 'danger', description });
    try {
      await reloadCases();
    } catch (reloadError: unknown) {
      logError('Error reloading run cases', reloadError);
    }
  };

  // Results save at once; who and when come back from the server.
  const saveResults = async (runCaseIds: number[], status: number) => {
    if (runCaseIds.length === 0) return;
    try {
      const rows: RunCaseType[] = await setRunCaseResults(jwt, Number(runId), runCaseIds, status);
      const user = tokenContext.token.user;
      const me = user?.id ? { id: user.id, username: user.username } : null;
      mergeRunCases(rows, (row) => ({
        status: row.status,
        testedByUserId: row.testedByUserId,
        testedAt: row.testedAt,
        statusFromSteps: row.statusFromSteps,
        testedBy: row.testedByUserId ? me : null,
      }));
      await fetchRunAndStatusCount();
    } catch (error: unknown) {
      await actionFailed('Error saving results', error);
    }
  };

  const saveAssignee = async (runCaseIds: number[], userId: number | null) => {
    if (runCaseIds.length === 0) return;
    try {
      const rows: RunCaseType[] = await assignRunCases(jwt, Number(runId), runCaseIds, userId);
      mergeRunCases(rows, (row) => ({ assigneeUserId: row.assigneeUserId }));
    } catch (error: unknown) {
      await actionFailed('Error assigning run cases', error);
    }
  };

  const handleChangeStatus = (changeCaseId: number, newStatus: number) => {
    const runCaseId = testCases.find((tc) => tc.id === changeCaseId)?.RunCases?.[0]?.id;
    if (runCaseId && runCaseId > 0) saveResults([runCaseId], newStatus);
  };

  const handleBulkResult = (status: number) => {
    saveResults(selectedRunCaseIds(), status);
    clearSelection();
  };

  const handleBulkAssignCases = (userId: number | null) => {
    saveAssignee(selectedRunCaseIds(), userId);
    clearSelection();
  };

  const handleRemoveCases = async () => {
    setIsRemoveOpen(false);
    const ids = new Set(selectedRunCaseIds());
    const removed = testCases
      .filter((tc) => ids.has(tc.RunCases?.[0]?.id ?? 0))
      .map((tc) => ({ ...tc, RunCases: [{ ...(tc.RunCases?.[0] as RunCaseType), editState: 'deleted' as const }] }));
    if (removed.length === 0) return;
    try {
      await updateRunCases(jwt, Number(runId), removed);
      setTestCases((current) =>
        current.map((tc) => (ids.has(tc.RunCases?.[0]?.id ?? 0) ? { ...tc, RunCases: [] } : tc))
      );
      setSelectedKeys(new Set([]));
      await fetchRunAndStatusCount();
    } catch (error: unknown) {
      await actionFailed('Error removing run cases', error);
    }
  };

  const handleIncludeExcludeCase = async (isInclude: boolean, clickedTestCaseId: number) => {
    setIsDirty(true);
    const keys = [clickedTestCaseId];
    const newTestCases = includeExcludeTestCases(isInclude, keys, Number(runId), testCases);
    setTestCases(newTestCases);
  };

  const handleBulkIncludeExcludeCases = async (isInclude: boolean) => {
    setIsDirty(true);
    const newTestCases = includeExcludeTestCases(isInclude, selectedCaseIds(), Number(runId), testCases);
    setTestCases(newTestCases);
    setSelectedKeys(new Set([]));
  };

  // sign-off and reopen change what may be edited: drop unsaved edits and load the run afresh
  const reloadAfterLockChange = async () => {
    setIsDirty(false);
    setView('run');
    try {
      await reloadCases();
    } catch (error: unknown) {
      logError('Error reloading run', error);
    }
  };

  const editRun = (changes: Partial<RunType>) => {
    setIsDirty(true);
    setEdits((current) => ({ ...current, ...changes }));
  };

  const switchView = (next: 'run' | 'add') => {
    setSelectedKeys(new Set([]));
    setView(next);
  };

  const onSave = async () => {
    if (isTooLong(testRun.name) || isTooLong(testRun.description ?? '')) return;
    setIsUpdating(true);
    try {
      await updateRun(tokenContext.token.access_token, testRun);
      await updateRunCases(tokenContext.token.access_token, Number(runId), testCases);
      await reloadCases();
      const isAllSaved = latestEdits.current === edits;
      if (isAllSaved) setEdits({}); // typed meanwhile: keep it, still unsaved

      addToast({
        title: 'Success',
        color: 'success',
        description: messages.updatedTestRun,
      });
      if (isAllSaved) setIsDirty(false);
    } catch (error) {
      logError('Error saving run:', error);
      if (await refusedByLock()) return;
      addToast({
        title: 'Error',
        color: 'danger',
        description: 'Failed to save run. Please try again.',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  // **************************************************************************
  // Side panel (?case=)
  // **************************************************************************
  const runPath = `/projects/${projectId}/runs/${runId}`;
  const openCase = (caseId: number) => router.replace(`${runPath}?case=${caseId}`, { scroll: false });
  const closeCase = () => router.replace(runPath, { scroll: false });
  const openRunCase = testCases.find((tc) => tc.id === openCaseId && isInRun(tc))?.RunCases?.[0];
  const openIndex = orderedIds.indexOf(openCaseId ?? 0);
  const isPanelOpen = view === 'run' && !!openCaseId && !!openRunCase;

  // the tree folds away while the panel is open; the toggle brings it back
  useEffect(() => setShowTree(!isPanelOpen), [isPanelOpen]);

  const executeRun = () => {
    const firstUntested = orderedIds.find((id) => testCases.find((tc) => tc.id === id)?.RunCases?.[0]?.status === 0);
    const first = firstUntested ?? orderedIds[0];
    if (first) openCase(first);
  };

  const onPanelResult = (row: RunCaseType) => {
    const user = tokenContext.token.user;
    const me = user?.id ? { id: user.id, username: user.username } : null;
    // a step result that leaves the case result alone keeps its tester (and the name we already show)
    mergeRunCases([row], (r) => ({
      status: r.status,
      testedByUserId: r.testedByUserId,
      testedAt: r.testedAt,
      statusFromSteps: r.statusFromSteps,
      ...(r.testedByUserId === null ? { testedBy: null } : r.testedByUserId === me?.id ? { testedBy: me } : {}),
    }));
    fetchRunAndStatusCount().catch((error: unknown) => logError('Error fetching run', error));
  };

  // **************************************************************************
  // Filter
  // **************************************************************************
  const [showFilter, setShowFilter] = useState(false);
  const [activeFilterNum, setActiveFilterNum] = useState(0);

  const onFilterChange = async (search: string, status: number[], tag: number[], assignee?: string) => {
    // filtering reloads the cases, which would drop unsaved Add cases changes; the run's own fields are safe
    if (testCases.some((tc) => ['new', 'deleted'].includes(tc.RunCases?.[0]?.editState ?? ''))) {
      addToast({
        title: 'Error',
        color: 'danger',
        description: messages.pleaseSave,
      });
      return;
    }

    const resolvedAssignee = assignee === 'me' ? String(tokenContext.token.user?.id ?? '') : (assignee ?? '');

    setSearchFilter(search);
    setStatusFilter(status);
    setTagFilter(tag);
    setAssigneeFilter(assignee ?? '');
    setActiveFilterNum((search ? 1 : 0) + (status.length > 0 ? 1 : 0) + (tag.length > 0 ? 1 : 0) + (assignee ? 1 : 0));
    await initTestCases(search, status.map(String), tag.map(String), resolvedAssignee || undefined);
  };

  const editor = (
    <>
      <div className="border-b w-full p-3 flex flex-wrap gap-2 items-center justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-y-1">
          <Tooltip content={messages.backToRuns}>
            <Button
              isIconOnly
              size="sm"
              className="rounded-full"
              onPress={() => router.push(`/projects/${projectId}/runs`, { locale: locale })}
            >
              <ArrowLeft size={16} />
            </Button>
          </Tooltip>
          <span className="text-default-500 ms-2 whitespace-nowrap">{itemRef('TR', testRun.number)}</span>
          <h1 className="min-w-0 font-semibold ms-2 wrap-anywhere">{testRun.name}</h1>
          {testRun.planId && testRun.planNumber && (
            <Link
              href={`/projects/${projectId}/plans/${testRun.planId}`}
              locale={locale as LocaleCodeType}
              className={`${NextUiLinkClasses} ms-3 text-sm`}
              data-testid="run-from-plan"
            >
              {messages.fromPlan} {itemRef('TP', testRun.planNumber)}
            </Link>
          )}
          {testRun.rerunOfRunId && rerunOfName && (
            <Link
              href={`/projects/${projectId}/runs/${testRun.rerunOfRunId}`}
              locale={locale as LocaleCodeType}
              className={`${NextUiLinkClasses} ms-3 text-sm`}
              data-testid="run-rerun-of"
            >
              {messages.rerunOf} {rerunOfName}
            </Link>
          )}
        </div>
        <div className="flex flex-wrap gap-y-2 items-center">
          <Button
            size="sm"
            variant="bordered"
            className="me-2"
            startContent={<UserCheck size={16} />}
            onPress={() => onFilterChange(searchFilter, statusFilter, tagFilter, 'me')}
          >
            {messages.assignedToMe}
          </Button>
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
                  className="me-2"
                >
                  {messages.filter}
                </Button>
              </PopoverTrigger>
            </Badge>
            <PopoverContent>
              <TestRunFilter
                messages={messages}
                testRunCaseStatusMessages={testRunCaseStatusMessages}
                activeSearchFilter={searchFilter}
                activeStatusFilters={statusFilter}
                activeTagFilters={tagFilter}
                activeAssigneeFilter={assigneeFilter}
                projectId={projectId}
                members={people}
                onFilterChange={(newTitleFilter, newStatusFilters, newTagFilters, newAssigneeFilter) => {
                  setShowFilter(false);
                  onFilterChange(newTitleFilter, newStatusFilters, newTagFilters, newAssigneeFilter);
                }}
              />
            </PopoverContent>
          </Popover>
          <Dropdown placement="bottom-end">
            <DropdownTrigger>
              <Button
                variant="bordered"
                size="sm"
                className="me-2"
                startContent={<FileDown size={16} />}
                endContent={<ChevronDown size={16} />}
              >
                {messages.export}
              </Button>
            </DropdownTrigger>
            <DropdownMenu
              disallowEmptySelection
              aria-label="Export options"
              disabledKeys={isPreparingEvidence ? ['zip'] : []}
            >
              <DropdownItem
                key="xlsx"
                startContent={<FileSpreadsheet size={16} />}
                onPress={() => handleExport('xlsx')}
              >
                Excel (xlsx)
              </DropdownItem>
              <DropdownItem key="xml" startContent={<FileCode size={16} />} onPress={() => handleExport('xml')}>
                xml
              </DropdownItem>
              <DropdownItem key="json" startContent={<FileJson size={16} />} onPress={() => handleExport('json')}>
                json
              </DropdownItem>
              <DropdownItem key="csv" startContent={<FileSpreadsheet size={16} />} onPress={() => handleExport('csv')}>
                csv
              </DropdownItem>
              {locked && testRun.signOff ? (
                <DropdownItem key="zip" startContent={<FileArchive size={16} />} onPress={handleEvidence}>
                  {messages.evidenceZip}
                </DropdownItem>
              ) : null}
            </DropdownMenu>
          </Dropdown>
          <Dropdown placement="bottom-end">
            <DropdownTrigger>
              <Button
                variant="bordered"
                size="sm"
                className="me-2"
                startContent={<Ellipsis size={16} />}
                endContent={<ChevronDown size={16} />}
              >
                {messages.more}
              </Button>
            </DropdownTrigger>
            <DropdownMenu aria-label={messages.more} disabledKeys={isReporter ? [] : ['rerun']}>
              {[
                canSign && !locked && (
                  <DropdownItem
                    key="sign-off"
                    startContent={<ShieldCheck size={16} />}
                    onPress={() => setIsSignOffOpen(true)}
                  >
                    {messages.signOff}
                  </DropdownItem>
                ),
                canSign && locked && (
                  <DropdownItem
                    key="reopen"
                    startContent={<LockOpen size={16} />}
                    onPress={() => setIsReopenOpen(true)}
                  >
                    {messages.reopen}
                  </DropdownItem>
                ),
                <DropdownItem key="report" startContent={<FileText size={16} />} onPress={handleReport}>
                  {messages.report}
                </DropdownItem>,
                <DropdownItem key="rerun" startContent={<Repeat size={16} />} onPress={() => setIsRerunOpen(true)}>
                  {messages.createRerun}
                </DropdownItem>,
              ].filter((item) => item !== false)}
            </DropdownMenu>
          </Dropdown>
          {!locked && (
            <Button
              startContent={
                <Badge isInvisible={!isDirty} color="danger" size="sm" content="" shape="circle">
                  <Save size={16} />
                </Badge>
              }
              size="sm"
              isDisabled={!tokenContext.isProjectReporter(Number(projectId))}
              color="primary"
              isLoading={isUpdating}
              onPress={onSave}
            >
              {isUpdating ? messages.updating : messages.update}
            </Button>
          )}
          <Button
            size="sm"
            color="primary"
            variant="flat"
            className="ms-2"
            startContent={<Play size={16} />}
            isDisabled={view !== 'run' || orderedIds.length === 0}
            onPress={executeRun}
          >
            {messages.executeRun}
          </Button>
        </div>
      </div>

      <div className="container mx-auto max-w-5xl pt-6 px-6 grow">
        <Card shadow="none" className="border border-divider">
          <CardBody className="flex-row flex-wrap gap-x-6 gap-y-4 p-4">
            <div className="w-full max-w-96">
              <div className="h-72">
                <div className="flex items-center">
                  <h2 className="font-semibold">{messages.progress}</h2>
                  <Tooltip content={messages.refresh}>
                    <Button
                      isIconOnly
                      size="sm"
                      className="rounded-full bg-transparent ms-1"
                      onPress={fetchRunAndStatusCount}
                    >
                      <RotateCw size={16} />
                    </Button>
                  </Tooltip>
                </div>

                <RunProgressChart
                  statusCounts={runStatusCounts}
                  testRunCaseStatusMessages={testRunCaseStatusMessages}
                  theme={theme}
                />
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm" data-testid="result-counts">
                {RESULT_ORDER.map((status) => {
                  const uid = testRunCaseStatus[status].uid;
                  return (
                    <span key={uid} className="flex items-center gap-1" data-testid={`result-count-${uid}`}>
                      <RunCaseStatus uid={uid} />
                      {testRunCaseStatusMessages[uid]}
                      <span className="font-bold">{runStatusCounts.find((c) => c.status === status)?.count ?? 0}</span>
                    </span>
                  );
                })}
              </div>
            </div>
            <div className="min-w-64 grow">
              <Input
                size="sm"
                type="text"
                variant="bordered"
                label={messages.title}
                value={testRun.name}
                isInvalid={isTooLong(testRun.name)}
                isDisabled={!isReporter || locked}
                errorMessage={messages.tooLong}
                onChange={(e) => editRun({ name: e.target.value })}
                className="mt-3"
              />

              <Textarea
                size="sm"
                variant="bordered"
                label={messages.description}
                value={testRun.description ?? ''}
                isInvalid={isTooLong(testRun.description ?? '')}
                errorMessage={messages.tooLong}
                isDisabled={!isReporter || locked}
                onValueChange={(changeValue) => editRun({ description: changeValue })}
                className="mt-3"
              />

              {locked ? (
                <div className="mt-3 text-sm" data-testid="run-signed-off">
                  <div className="flex items-center gap-2">
                    <Chip color="success" variant="flat" size="sm">
                      {messages.signedOff}
                    </Chip>
                    {testRun.signOff && (
                      <span>
                        {messages.signedOffBy
                          .replace('{name}', testRun.signOff.signedBy.label)
                          .replace('{date}', new Date(testRun.signOff.signedAt).toLocaleString(locale))}
                      </span>
                    )}
                  </div>
                  {testRun.signOff?.comment && (
                    <p className="mt-1 whitespace-pre-wrap text-default-500">{testRun.signOff.comment}</p>
                  )}
                </div>
              ) : (
                <Select
                  size="sm"
                  variant="bordered"
                  isDisabled={!isReporter}
                  selectedKeys={[testRunStatus[testRun.state].uid]}
                  onSelectionChange={(newSelection) => {
                    if (newSelection !== 'all' && newSelection.size !== 0) {
                      const selectedUid = Array.from(newSelection)[0];
                      const index = testRunStatus.findIndex((template) => template.uid === selectedUid);
                      editRun({ state: index });
                    }
                  }}
                  label={messages.status}
                  className="mt-3 max-w-xs"
                >
                  {RUN_STATE_CHOICES.map((index) => (
                    <SelectItem key={testRunStatus[index].uid}>
                      {runStatusMessages[testRunStatus[index].uid]}
                    </SelectItem>
                  ))}
                </Select>
              )}
            </div>
          </CardBody>
        </Card>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Tooltip content={showTree ? messages.hideFolders : messages.showFolders}>
              <Button
                isIconOnly
                size="sm"
                variant="light"
                aria-label={showTree ? messages.hideFolders : messages.showFolders}
                onPress={() => setShowTree(!showTree)}
              >
                {showTree ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
              </Button>
            </Tooltip>
            <h2 className="font-semibold">{messages.selectTestCase}</h2>
            <Button
              size="sm"
              variant="bordered"
              isDisabled={!isReporter || locked}
              startContent={view === 'run' ? <ListPlus size={16} /> : <ArrowLeft size={16} />}
              onPress={() => switchView(view === 'run' ? 'add' : 'run')}
              data-testid="toggle-add-cases"
            >
              {view === 'run' ? messages.addCases : messages.backToRun}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(selectedKeys === 'all' || selectedKeys.size > 0) && view === 'run' && !locked && (
              <>
                <Dropdown>
                  <DropdownTrigger>
                    <Button
                      size="sm"
                      color="primary"
                      isDisabled={!isReporter}
                      startContent={<CircleCheckBig size={16} />}
                      endContent={<ChevronDown size={16} />}
                    >
                      {messages.setResult}
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu aria-label={messages.setResult}>
                    {RESULT_ORDER.map((status) => (
                      <DropdownItem
                        key={testRunCaseStatus[status].uid}
                        startContent={<RunCaseStatus uid={testRunCaseStatus[status].uid} />}
                        onPress={() => handleBulkResult(status)}
                      >
                        {testRunCaseStatusMessages[testRunCaseStatus[status].uid]}
                      </DropdownItem>
                    ))}
                  </DropdownMenu>
                </Dropdown>
                {isManager && (
                  <AssigneePicker
                    isAvatarOnly={false}
                    assigneeUserId={null}
                    members={people}
                    isDisabled={false}
                    unassignedLabel={messages.unassigned}
                    searchPlaceholder={messages.searchAssignee}
                    triggerLabel={messages.assignSelected}
                    onAssign={(userId) => handleBulkAssignCases(userId)}
                  />
                )}
                <Button
                  size="sm"
                  variant="bordered"
                  isDisabled={!isReporter}
                  startContent={<Undo2 size={16} />}
                  onPress={() => handleBulkResult(0)}
                >
                  {messages.resetResults}
                </Button>
                <Button
                  size="sm"
                  color="danger"
                  className="text-danger-600"
                  variant="bordered"
                  isDisabled={!isReporter}
                  startContent={<Trash2 size={16} />}
                  onPress={() => setIsRemoveOpen(true)}
                >
                  {messages.remove}
                </Button>
              </>
            )}
            {(selectedKeys === 'all' || selectedKeys.size > 0) && view === 'add' && (
              <Dropdown>
                <DropdownTrigger>
                  <Button size="sm" isDisabled={!isReporter} color="primary" endContent={<ChevronDown size={16} />}>
                    {messages.testCaseSelection}
                  </Button>
                </DropdownTrigger>
                <DropdownMenu aria-label="test case select actions">
                  <DropdownItem
                    key="include"
                    startContent={<CopyPlus size={16} />}
                    onPress={() => handleBulkIncludeExcludeCases(true)}
                  >
                    {messages.includeInRun}
                  </DropdownItem>
                  <DropdownItem
                    key="exclude"
                    startContent={<CopyMinus size={16} />}
                    onPress={() => handleBulkIncludeExcludeCases(false)}
                  >
                    {messages.excludeFromRun}
                  </DropdownItem>
                </DropdownMenu>
              </Dropdown>
            )}
          </div>
        </div>
        <DeleteConfirmDialog
          isOpen={isRemoveOpen}
          onCancel={() => setIsRemoveOpen(false)}
          onConfirm={handleRemoveCases}
          closeText={messages.close}
          confirmText={messages.removeCasesConfirm.replace('{count}', String(selectedRunCaseIds().length))}
          deleteText={messages.removeCases}
        />
        {isRerunOpen && (
          <RerunDialog
            projectId={projectId}
            run={testRun}
            members={members}
            onClose={() => setIsRerunOpen(false)}
            messages={messages}
            testRunCaseStatusMessages={testRunCaseStatusMessages}
            locale={locale as LocaleCodeType}
          />
        )}
        {isSignOffOpen && (
          <SignOffDialog
            run={testRun}
            onClose={() => setIsSignOffOpen(false)}
            onSignedOff={reloadAfterLockChange}
            messages={messages}
            testRunCaseStatusMessages={testRunCaseStatusMessages}
          />
        )}
        {isReopenOpen && (
          <ReopenDialog
            run={testRun}
            onClose={() => setIsReopenOpen(false)}
            onReopened={reloadAfterLockChange}
            messages={messages}
          />
        )}

        {locked && (
          <p className="mt-3 text-sm text-default-500" data-testid="run-locked-hint">
            {messages.lockedHint}
          </p>
        )}
        <div className="mt-3 mb-10 flex overflow-hidden rounded-xl border border-divider bg-content1">
          <div className={`w-3/12 border-r border-divider ${showTree ? '' : 'hidden'}`}>
            <Tree
              data={treeWithDeleted}
              className="w-full"
              indent={16}
              rowHeight={42}
              overscanCount={5}
              paddingTop={20}
              paddingBottom={20}
              padding={20}
              width="100%"
              openByDefault={false}
              disableDrop={true}
              disableDrag={true}
            >
              {({ node, style }: { node: NodeApi<TreeNodeData>; style: React.CSSProperties }) => (
                <TreeItem
                  style={style}
                  isSelected={node.data.id === selectedFolderId}
                  onClick={() => {
                    setSelectedKeys(new Set([]));
                    setSelectedFolderId(node.data.id);
                  }}
                  toggleButton={
                    node.data.children && node.data.children.length > 0 ? (
                      <Button
                        size="sm"
                        className="bg-transparent rounded-full h-6 w-6 min-w-4"
                        isIconOnly
                        onPress={() => node.toggle()}
                      >
                        {node.isOpen ? (
                          <ChevronDown size={20} color="#F7C24E" />
                        ) : (
                          <ChevronRight size={20} color="#F7C24E" />
                        )}
                      </Button>
                    ) : null
                  }
                  icon={<Folder size={20} color="#F7C24E" fill="#F7C24E" />}
                  label={node.data.name}
                />
              )}
            </Tree>
          </div>
          <div className={`${showTree ? 'w-9/12' : 'w-full'} overflow-x-auto`}>
            <TestCaseSelector
              projectId={projectId}
              runId={runId}
              locale={locale}
              cases={filteredTestCases}
              view={view}
              isDisabled={!isReporter || locked}
              isManager={isManager && !locked}
              members={people}
              selectedKeys={selectedKeys}
              onSelectionChange={setSelectedKeys}
              onChangeStatus={handleChangeStatus}
              onIncludeCase={(includeTestId) => handleIncludeExcludeCase(true, includeTestId)}
              onExcludeCase={(excludeCaseId) => handleIncludeExcludeCase(false, excludeCaseId)}
              onAssignCase={(runCaseId, userId) => saveAssignee([runCaseId], userId)}
              onOpenCase={openCase}
              onOrderChange={setOrderedIds}
              openCaseId={isPanelOpen ? openCaseId : null}
              messages={messages}
              testRunCaseStatusMessages={testRunCaseStatusMessages}
              priorityMessages={priorityMessages}
              testTypeMessages={testTypeMessages}
            />
          </div>
        </div>

        <h2 className="font-semibold">{historyMessages.title}</h2>
        <div className="mt-3 mb-6">
          <History
            entityType="run"
            entityId={Number(runId)}
            messages={historyMessages}
            // a save, a sign-off or reopen, an evidence export
            refreshKey={`${testRun.updatedAt}-${testRun.signOff?.id}-${isPreparingEvidence}`}
          />
        </div>
      </div>
    </>
  );

  return (
    <ResizablePanes
      leftPane={editor}
      isRightHidden={!isPanelOpen}
      defaultLeftWidth={55}
      rightPane={
        isPanelOpen && openCaseId && openRunCase ? (
          <RunCasePanel
            projectId={projectId}
            runId={runId}
            caseId={openCaseId}
            runCase={openRunCase}
            locked={locked}
            frozenCase={frozenCases.find((c) => c.runCaseId === openRunCase.id)}
            initialTab={searchParams.get('tab')}
            members={people}
            locale={locale}
            hasPrev={openIndex > 0}
            hasNext={openIndex >= 0 && openIndex < orderedIds.length - 1}
            onResult={onPanelResult}
            onSaveFailed={actionFailed}
            onAssign={(userId) => saveAssignee([openRunCase.id], userId)}
            onPrev={() => openCase(orderedIds[openIndex - 1])}
            onNext={() => openCase(orderedIds[openIndex + 1])}
            onClose={closeCase}
            messages={messages}
            testRunCaseStatusMessages={testRunCaseStatusMessages}
            priorityMessages={priorityMessages}
            testTypeMessages={testTypeMessages}
            commentMessages={commentMessages}
            attachmentMessages={attachmentMessages}
            historyMessages={historyMessages}
          />
        ) : null
      }
    />
  );
}
