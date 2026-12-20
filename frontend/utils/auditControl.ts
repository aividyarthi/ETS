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

/** A value as History and the Audit Log show it: null as —, objects as JSON. */
const showValue = (value: unknown) =>
  value === null || value === undefined ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);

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

export { showValue, changedFields, fetchHistory, auditQuery, fetchAuditLog, exportAuditLog, verifyAuditChain };
