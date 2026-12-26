import type { ImportMessages } from './caseImport';

type CaseType = {
  id: number;
  /** Counts from 1 in the project: the 7 of HC-TC-7. */
  number: number;
  title: string;
  state: number;
  priority: number;
  type: number;
  automationStatus: number;
  description: string;
  template: number;
  preConditions: string;
  expectedResults: string;
  /** The case's key in the file it was imported from. */
  externalId?: string | null;
  folderId: number;
  ownerUserId?: number | null;
  updatedAt?: string;
  deletedAt?: string | null;
  Steps?: StepType[];
  RunCases?: RunCaseType[];
  Attachments?: AttachmentType[];
  Tags?: {
    id: number;
    name: string;
  }[];
};

/** A row of GET /cases/tree. */
type CaseTableRowType = CaseType & {
  owner: { id: number; username: string; avatarPath: string | null } | null;
  folderPath: string[];
  lastResult: { status: number; runId: number; runName: string; runCreatedAt: string } | null;
};

type CaseTableFilters = { search?: string; priority?: number[]; type?: number[]; tag?: number[] };

type CaseStepType = {
  createdAt?: Date;
  updatedAt?: Date;
  CaseId?: number;
  StepId?: number;
  stepNo: number;
};

type StepType = {
  id: number;
  step: string;
  result: string;
  createdAt: Date;
  updatedAt: Date;
  caseSteps: CaseStepType;
  uid: string;
  editState: 'notChanged' | 'changed' | 'new' | 'deleted';
};

type RunCaseType = {
  id: number;
  runId: number;
  caseId: number;
  status: number;
  editState: 'notChanged' | 'changed' | 'new' | 'deleted';
  commentCount?: number;
  assigneeUserId: number | null;
  testedByUserId?: number | null;
  testedAt?: string | null;
  statusFromSteps?: boolean;
  testedBy?: { id: number; username: string } | null;
};

type CaseAttachmentType = {
  createdAt: Date;
  updatedAt: Date;
  caseId: number;
  attachmentId: number;
};

type RunCaseAttachmentType = {
  createdAt: Date;
  updatedAt: Date;
  runCaseId: number;
  attachmentId: number;
};

// An attachment belongs either to a test case or to a test case within a run,
// so only the join table it came through is present.
type AttachmentType = {
  id: number;
  title: string;
  detail: string;
  filename: string;
  createdAt: Date;
  updatedAt: Date;
  caseAttachments?: CaseAttachmentType;
  runCaseAttachments?: RunCaseAttachmentType;
};

type CasesMessages = {
  testCaseList: string;
  id: string;
  title: string;
  priority: string;
  actions: string;
  deleteCase: string;
  close: string;
  areYouSure: string;
  delete: string;
  newTestCase: string;
  export: string;
  status: string;
  noCasesFound: string;
  caseTitle: string;
  caseDescription: string;
  caseTitleOrDescription: string;
  create: string;
  pleaseEnter: string;
  tooLong: string;
  filter: string;
  clearAll: string;
  apply: string;
  selectPriorities: string;
  selected: string;
  type: string;
  selectTypes: string;
  casesSelected: string;
  /** Has {shown} and {total}. */
  showingCases: string;
  showMore: string;
  selectAction: string;
  move: string;
  clone: string;
  casesMoved: string;
  tags: string;
  casesCloned: string;
  selectTags: string;
  import: string;
  importCases: string;
  downloadTemplate: string;
  clickToUpload: string;
  orDragAndDrop: string;
  maxFileSize: string;
  importDialog: ImportMessages;
  createMore: string;
  owner: string;
  lastResult: string;
  lastRun: string;
  notRun: string;
  columns: string;
  groupByFolder: string;
  folder: string;
  quickCreate: string;
  duplicate: string;
  copyTo: string;
  moveTo: string;
  chooseFolder: string;
  untitledCase: string;
  edit: string;
  bulkEdit: string;
  automationStatus: string;
  automated: string;
  automationNotRequired: string;
  cannotBeAutomated: string;
  obsolete: string;
  template: string;
  text: string;
  step: string;
  noOwner: string;
  addTags: string;
  removeTags: string;
  multipleValues: string;
  preview: string;
  confirm: string;
  back: string;
  noChanges: string;
  casesUpdated: string;
  changes: string;
};

type CaseMessages = {
  backToCases: string;
  caseDeleted: string;
  createAndNext: string;
  caseConflict: string;
  reload: string;
  updating: string;
  update: string;
  updatedTestCase: string;
  basic: string;
  title: string;
  key: string;
  tooLong: string;
  description: string;
  testCaseDescription: string;
  priority: string;
  type: string;
  automationStatus: string;
  automated: string;
  automationNotRequired: string;
  cannotBeAutomated: string;
  obsolete: string;
  template: string;
  testDetail: string;
  preconditions: string;
  expectedResult: string;
  step: string;
  text: string;
  steps: string;
  newStep: string;
  detailsOfTheStep: string;
  deleteThisStep: string;
  insertStep: string;
  hintNoExpected: string;
  hintSeveralActions: string;
  hintVague: string;
  hintCondition: string;
  hintCheckInStep: string;
  attachments: string;
  delete: string;
  download: string;
  close: string;
  deleteFile: string;
  clickToUpload: string;
  orDragAndDrop: string;
  maxFileSize: string;
  areYouSureLeave: string;
  tags: string;
  createTag: string;
  maxTagsLimit: string;
  tagAlreadyExists: string;
  tagCreatedAndAdded: string;
  errorCreatingTag: string;
  errorUpdatingTestCase: string;
  searchOrCreateTag: string;
  noTagsSelected: string;
  owner: string;
  noOwner: string;
  details: string;
  previous: string;
  next: string;
  position: string;
  expand: string;
  collapse: string;
};

export type {
  CaseType,
  RunCaseType,
  CaseTableRowType,
  CaseTableFilters,
  StepType,
  AttachmentType,
  RunCaseAttachmentType,
  CasesMessages,
  CaseMessages,
};
