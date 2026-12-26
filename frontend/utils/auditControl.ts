import Config from '@/config/config';
import { getFilenameFromContentDisposition } from '@/utils/request';
import type { AuditEventType, AuditFilters, AuditPage, HistoryEntityType } from '@/types/audit';
const apiServer = Config.apiServer;

async function getOk(jwt: string, path: string): Promise<Response> {
  const response = await fetch(`${apiServer}${path}`, { headers: { Authorization: `Bearer ${jwt}` } });
  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }
  return response;
}

async function fetchHistory(jwt: string, entityType: HistoryEntityType, entityId: number): Promise<AuditEventType[]> {
  return (await getOk(jwt, `/history?entityType=${entityType}&entityId=${entityId}`)).json();
}

/** Query string for /audit and /audit/export: dates are local days, `to` runs to the end of its day. */
function auditQuery({ from, to, projectId, actorId, action, page }: AuditFilters & { page?: number }): string {
  const params = new URLSearchParams();
  if (from) params.set('from', new Date(`${from}T00:00:00`).toISOString());
  if (to) params.set('to', new Date(`${to}T23:59:59.999`).toISOString());
  if (projectId) params.set('projectId', projectId);
  if (actorId) params.set('actorId', actorId);
  if (action) params.set('action', action);
  if (page) params.set('page', String(page));
  const query = params.toString();
  return query ? `?${query}` : '';
}

async function fetchAuditLog(jwt: string, filters: AuditFilters, page = 1): Promise<AuditPage> {
  return (await getOk(jwt, `/audit${auditQuery({ ...filters, page })}`)).json();
}

async function exportAuditLog(jwt: string, filters: AuditFilters): Promise<void> {
  const response = await getOk(jwt, `/audit/export${auditQuery(filters)}`);
  const filename = getFilenameFromContentDisposition(response.headers.get('content-disposition')) ?? 'audit-log.csv';
  const objectUrl = window.URL.createObjectURL(await response.blob());
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(objectUrl);
}

async function verifyAuditChain(jwt: string): Promise<{ ok: boolean; checked: number; firstBrokenId: string | null }> {
  return (await getOk(jwt, '/audit/verify')).json();
}

const ADDED = ['create', 'add', 'clone', 'duplicate', 'import'];
const REMOVED = ['delete', 'remove', 'revoke'];

/** What an action such as `case.update` did, for its colour and icon. */
function actionKind(action: string): 'added' | 'removed' | 'other' {
  const verb = action.split('.')[1];
  return ADDED.includes(verb) ? 'added' : REMOVED.includes(verb) ? 'removed' : 'other';
}

/** A value as History and the Audit Log show it: null as —, objects as JSON. */
const showValue = (value: unknown) =>
  value === null || value === undefined ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);

const USER_FIELDS = ['assigneeUserId', 'ownerUserId', 'createdByUserId'];

/** The users an event's changes name, including the owners in a plan query's conditions. */
const userIdsIn = (event: Pick<AuditEventType, 'before' | 'after'>): number[] =>
  changedFields(event).flatMap(([field, ...sides]) =>
    sides
      .flatMap((v) => (field === 'conditions' ? (v as { ownerUserId?: unknown } | null)?.ownerUserId : v))
      .filter((v) => typeof v === 'number' && (field === 'conditions' || USER_FIELDS.includes(field)))
  ) as number[];

/** A field's value as History shows it: codes by label, users by name; anything without one as showValue does. */
function showField(
  field: string,
  value: unknown,
  labels: Record<string, string[]>,
  users: Map<number, string>
): string {
  if (field === 'conditions' && value && typeof value === 'object') {
    const parts = Object.entries(value).map(([key, v]) => `${key}: ${showField(key, v, labels, users)}`);
    return parts.join('; ') || showValue(null);
  }
  const isUser = USER_FIELDS.includes(field);
  if (Array.isArray(value) && (isUser || labels[field])) {
    return value.map((v) => showField(field, v, labels, users)).join(', ');
  }
  if (typeof value !== 'number') return showValue(value);
  return (isUser ? users.get(value) : labels[field]?.[value]) ?? showValue(value);
}

/**
 * [field, old, new] for each field on both sides of an update. Creates, deletes and adds carry a whole row on one
 * side only (a delete may add { reason }), so they list none.
 */
function changedFields({ before, after }: Pick<AuditEventType, 'before' | 'after'>): [string, unknown, unknown][] {
  if (!before || !after) return [];
  return Object.keys(before)
    .filter((field) => field in after)
    .map((field) => [field, before[field], after[field]]);
}

export {
  actionKind,
  showValue,
  showField,
  userIdsIn,
  changedFields,
  fetchHistory,
  auditQuery,
  fetchAuditLog,
  exportAuditLog,
  verifyAuditChain,
};
