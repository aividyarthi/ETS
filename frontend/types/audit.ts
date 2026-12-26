type AuditEventType = {
  id: string;
  occurredAt: string;
  actorType: string;
  actorId: number | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: number | null;
  projectId: number | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  requestId: string | null;
};

/** The Audit Log page's filters as the form holds them: dates are YYYY-MM-DD, ids are strings, blanks mean all. */
type AuditFilters = {
  from?: string;
  to?: string;
  projectId?: string;
  actorId?: string;
  action?: string;
};

type AuditPage = { events: AuditEventType[]; total: number; page: number; pageSize: number };

type HistoryEntityType = 'case' | 'run' | 'run_case' | 'plan';

type HistoryMessages = {
  title: string;
  noHistory: string;
  showMore: string;
  showLess: string;
  /** Between an action and its actor: "Case updated by alice". */
  by: string;
  filter: string;
  person: string;
  allPeople: string;
  noMatches: string;
  /** contains {count} */
  newestOnly: string;
  /** Readable labels by entity then verb: actions.case.update for `case.update`. */
  actions: Record<string, Record<string, string>>;
  /** Labels of the fields stored as a code, by field, in code order. */
  values: Record<string, string[]>;
};

export type { AuditEventType, AuditFilters, AuditPage, HistoryEntityType, HistoryMessages };

type AuditLogMessages = {
  auditLog: string;
  from: string;
  to: string;
  project: string;
  actor: string;
  action: string;
  actionPlaceholder: string;
  time: string;
  entity: string;
  requestId: string;
  changes: string;
  viewChanges: string;
  before: string;
  after: string;
  /** contains {count} */
  groupCount: string;
  copyRequestId: string;
  copied: string;
  copyFailed: string;
  clear: string;
  close: string;
  noEvents: string;
  loadFailed: string;
  exportCsv: string;
  verifyChain: string;
  /** contains {count} */
  chainIntact: string;
  /** contains {id} */
  chainBroken: string;
  actionFailed: string;
};

export type { AuditLogMessages };
