export type SearchHit = {
  id: number;
  /** The readable ID (HC-TC-7); a project's key. */
  ref: string | null;
  title: string;
  projectId: number;
  projectName: string;
};

export type SearchResult = {
  projects: SearchHit[];
  cases: (SearchHit & { folderId: number })[];
  plans: SearchHit[];
  runs: SearchHit[];
};

export type SearchMessages = {
  search: string;
  searchHint: string;
  searchNothing: string;
  /** contains {count}; for screen readers */
  searchCount: string;
  searchFailed: string;
  projects: string;
  searchCases: string;
  searchPlans: string;
  searchRuns: string;
};
