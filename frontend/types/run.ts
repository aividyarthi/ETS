type RunType = {
  id: number;
  name: string;
  configurations: number;
  description: string;
  state: number;
  projectId: number;
  planId: number | null;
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
  close: string;
  create: string;
};

type RunsMessages = {
  runList: string;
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
  noRunsFound: string;
  areYouSure: string;
  delete: string;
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
};

type RunDetailMessages = {
  caseDeleted: string;
  title: string;
  description: string;
  priority: string;
  type: string;
  tags: string;
  testDetail: string;
  steps: string;
  preconditions: string;
  expectedResult: string;
  detailsOfTheStep: string;
  caseDetail: string;
  comments: string;
  attachments: string;
  history: string;
};

export type {
  RunType,
  RunCaseType,
  RunStatusCountType,
  ProgressSeriesType,
  CaseSelection,
  CreateRunMessages,
  RunsMessages,
  RunMessages,
  RunDetailMessages,
};
