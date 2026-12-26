import type { CommentType } from './comment';

type RunType = {
  id: number;
  number: number;
  name: string;
  configurations: number;
  description: string;
  state: number;
  projectId: number;
  planId: number | null;
  /** The number of that plan (GET /runs/{id}). */
  planNumber?: number | null;
  rerunOfRunId?: number | null;
  /** The active sign-off (GET /runs/{id}); null when the run is not done. */
  signOff?: RunSignOffType | null;
  createdAt: string;
  updatedAt: string;
  RunCases?: RunCaseType[];
};

type RunCaseType = {
  id: number;
  runId: number;
  caseId: number;
  status: number;
  editState: 'notChanged' | 'changed' | 'new' | 'deleted';
  createdAt: string;
  updatedAt: string;
  assigneeUserId: number | null;
  testedByUserId?: number | null;
  testedAt?: string | null;
  statusFromSteps?: boolean;
  testedBy?: { id: number; username: string } | null;
};

/** A step's result in a run case (GET /runcases/{id}/steps); removed: the step is no longer on the case. */
type RunCaseStepView = {
  id: number;
  stepId: number;
  stepNo: number;
  stepText: string | null;
  expectedText: string | null;
  status: number;
  testedByUserId: number | null;
  testedAt: string | null;
  testedBy: { id: number; username: string } | null;
  removed: boolean;
  comments: CommentType[];
};

type RunSignOffType = {
  id: number;
  signedBy: { id: number; label: string };
  signedAt: string;
  comment: string | null;
};

type FrozenPerson = { id: number; label: string } | null;

/** A step as it was signed off (GET /runs/{id}/sign-off payload). */
type FrozenStepType = {
  stepId: number;
  stepNo: number;
  step: string | null;
  expected: string | null;
  result: number;
  testedBy: FrozenPerson;
  testedAt: string | null;
  removed: boolean;
};

/** A run case and its case content as they were signed off. */
type FrozenCaseType = {
  runCaseId: number;
  caseId: number;
  folderPath: string;
  title: string;
  description: string | null;
  preConditions: string | null;
  expectedResults: string | null;
  priority: number;
  type: number;
  template: number;
  result: number;
  statusFromSteps: boolean;
  testedBy: FrozenPerson;
  testedAt: string | null;
  assignee: FrozenPerson;
  steps: FrozenStepType[];
  attachments: { id: number; title: string; filename: string; sha256?: string | null }[];
};

type RunStatusCountType = {
  status: number;
  count: number;
};

type ProgressSeriesType = {
  name: string;
  data: number[];
};

/** Which cases a new run gets (POST /runs/with-cases). */
type CaseSelection =
  | { kind: 'project' }
  | { kind: 'folder'; folderId: number; subfolders: boolean }
  | { kind: 'cases'; caseIds: number[] }
  | { kind: 'plan'; planId: number };

type CreateRunMessages = {
  createTestRun: string;
  allCasesInProject: string;
  thisFolderOnly: string;
  thisFolderAndSubfolders: string;
  selectedCases: string;
  shownCases: string;
  casesCount: string;
  runName: string;
  runDescription: string;
  assignTo: string;
  caseOwners: string;
  onePerson: string;
  nobody: string;
  pickPerson: string;
  searchMembers: string;
  noCasesToAdd: string;
  pleaseEnter: string;
  tooLong: string;
  close: string;
  create: string;
};

type RunsMessages = {
  runList: string;
  progress: string;
  passedOf: string;
  startedBy: string;
  all: string;
  status: string;
  searchRuns: string;
  sortBy: string;
  sortNewest: string;
  sortOldest: string;
  sortName: string;
  run: string;
  newRun: string;
  editRun: string;
  deleteRun: string;
  id: string;
  name: string;
  description: string;
  lastUpdate: string;
  actions: string;
  runName: string;
  runDescription: string;
  close: string;
  create: string;
  update: string;
  pleaseEnter: string;
  tooLong: string;
  noRunsFound: string;
  areYouSure: string;
  delete: string;
  exportList: string;
  exportRunList: string;
  fromUtc: string;
  toUtc: string;
  exportListHint: string;
  exportListFailed: string;
  download: string;
};

type RunMessages = {
  backToRuns: string;
  caseDeleted: string;
  deletedFolders: string;
  updating: string;
  update: string;
  updatedTestRun: string;
  export: string;
  progress: string;
  refresh: string;
  id: string;
  title: string;
  pleaseEnter: string;
  tooLong: string;
  description: string;
  priority: string;
  status: string;
  actions: string;
  selectTestCase: string;
  testCaseSelection: string;
  includeInRun: string;
  excludeFromRun: string;
  noCasesFound: string;
  areYouSureLeave: string;
  type: string;
  testDetail: string;
  steps: string;
  key: string;
  preconditions: string;
  expectedResult: string;
  detailsOfTheStep: string;
  close: string;
  filter: string;
  clearAll: string;
  apply: string;
  selectStatus: string;
  pleaseSave: string;
  caseTitleOrDescription: string;
  selected: string;
  tags: string;
  selectTags: string;
  comments: string;
  assignee: string;
  unassigned: string;
  assignTo: string;
  assignedToMe: string;
  assignSelected: string;
  filterByAssignee: string;
  selectAssignee: string;
  searchAssignee: string;
  fromPlan: string;
  testedBy: string;
  addCases: string;
  backToRun: string;
  setResult: string;
  resetResults: string;
  remove: string;
  removeCases: string;
  removeCasesConfirm: string;
  attachments: string;
  history: string;
  executeRun: string;
  jumpToNext: string;
  caseResult: string;
  removedFromCase: string;
  setFromSteps: string;
  stepN: string;
  previousCase: string;
  nextCase: string;
  closePanel: string;
  showFolders: string;
  hideFolders: string;
  clickStepHint: string;
  moreResults: string;
  more: string;
  createRerun: string;
  evidenceZip: string;
  report: string;
  rerunName: string;
  rerunFrom: string;
  includeResults: string;
  keepAssignee: string;
  onePerson: string;
  nobody: string;
  casesCount: string;
  keepsPlanLink: string;
  rerunOf: string;
  signOff: string;
  signOffTitle: string;
  notPassedWarning: string;
  commentOptional: string;
  reopen: string;
  reopenTitle: string;
  reopenReason: string;
  signedOff: string;
  signedOffBy: string;
  asSignedOff: string;
  lockedHint: string;
};

export type {
  RunCaseStepView,
  RunType,
  RunSignOffType,
  FrozenStepType,
  FrozenCaseType,
  RunCaseType,
  RunStatusCountType,
  ProgressSeriesType,
  CaseSelection,
  CreateRunMessages,
  RunsMessages,
  RunMessages,
};
