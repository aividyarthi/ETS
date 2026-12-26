import { CaseTableRowType } from './case';

type PlanConditions = {
  priority?: number[];
  type?: number[];
  automationStatus?: number[];
  ownerUserId?: (number | null)[];
  tagIds?: number[];
  folderIds?: number[];
};

type QueryKind = 'list' | 'folders' | 'conditions';

type QueryInput =
  | { kind: 'list'; title?: string; caseIds: number[] }
  | { kind: 'folders'; title?: string; folderIds: number[] }
  | { kind: 'conditions'; title?: string; conditions: PlanConditions };

type PlanQueryType = {
  id: number;
  planId: number;
  kind: QueryKind;
  title: string;
  caseIds: number[];
  folderIds: number[];
  conditions: PlanConditions;
};

type PlanType = {
  id: number;
  number: number;
  projectId: number;
  title: string;
  description: string | null;
  createdByUserId: number | null;
  createdAt: string;
  updatedAt: string;
};

type PlanDetailType = PlanType & { queries: PlanQueryType[] };

type PlanListRowType = {
  id: number;
  number: number;
  title: string;
  description: string | null;
  caseCount: number;
  openRunCount: number;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type PlanCaseRowType = CaseTableRowType & { origins: number[] };

/** GET /plans/{planId}/overview */
type PlanOverviewType = {
  plan: {
    id: number;
    title: string;
    description: string | null;
    createdByUserId: number | null;
    createdByName: string | null;
    createdAt: string;
  };
  caseCount: number;
  projectCaseCount: number;
  runs: {
    id: number;
    name: string;
    state: number | null;
    createdAt: string;
    updatedAt: string;
    total: number;
    counts: Record<number, number>;
  }[];
  failureGrid: {
    runIds: number[];
    cases: { caseId: number; number: number; title: string; failCount: number; cells: (number | null)[] }[];
  };
};

type PlansMessages = {
  planList: string;
  newPlan: string;
  editPlan: string;
  deletePlan: string;
  id: string;
  title: string;
  description: string;
  cases: string;
  openRuns: string;
  lastRun: string;
  actions: string;
  edit: string;
  duplicate: string;
  delete: string;
  noPlansFound: string;
  filterByTitle: string;
  close: string;
  create: string;
  update: string;
  save: string;
  pleaseEnter: string;
  areYouSure: string;
  overview: string;
  testCases: string;
  details: string;
  created: string;
  updated: string;
  addByCondition: string;
  addByFolder: string;
  addFromList: string;
  queries: string;
  noQueries: string;
  origin: string;
  queryTitle: string;
  queryTitleHint: string;
  matchingCases: string;
  priority: string;
  type: string;
  automation: string;
  owner: string;
  tags: string;
  folders: string;
  nobody: string;
  search: string;
  groupByFolder: string;
  never: string;
  selectedCases: string;
  chooseAtLeastOne: string;
  planCopied: string;
  createdBy: string;
  coverage: string;
  coverageSentence: string;
  covered: string;
  notCovered: string;
  failureGrid: string;
  hidePassed: string;
  notInRun: string;
  runs: string;
  onlyOpenRuns: string;
  name: string;
  state: string;
  progress: string;
  noRuns: string;
  planNotFound: string;
  backToPlans: string;
};

export type {
  PlanConditions,
  QueryKind,
  QueryInput,
  PlanQueryType,
  PlanType,
  PlanDetailType,
  PlanListRowType,
  PlanCaseRowType,
  PlansMessages,
  PlanOverviewType,
};
