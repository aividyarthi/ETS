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

type HistoryEntityType = 'case' | 'run' | 'run_case';

type HistoryMessages = {
  title: string;
  noHistory: string;
  showMore: string;
  showLess: string;
  /** Readable labels by entity then verb: actions.case.update for `case.update`. */
  actions: Record<string, Record<string, string>>;
};

export type { AuditEventType, HistoryEntityType, HistoryMessages };
