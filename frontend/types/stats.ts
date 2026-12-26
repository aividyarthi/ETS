export type ProjectStats = {
  projectId: number;
  folders: number;
  cases: number;
  /** Cases whose last result is passed. */
  passedCases: number;
  runs: number;
  openRuns: number;
  /** At most three, the owner first. */
  people: { id: number; username: string; avatarPath: string | null }[];
  peopleCount: number;
};

export type RunStats = {
  runId: number;
  /** By status number. */
  counts: Record<number, number>;
  total: number;
  /** Null for a run made before the audit trail. */
  startedBy: string | null;
};

export type LastSignIn = { userId: number; at: string };

export type TagStats = { tagId: number; cases: number };
