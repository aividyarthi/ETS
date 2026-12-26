import type { AuditEventType } from '@/types/audit';

/** Neighbouring events of one request together. The order never changes: the same ID further down is a new group. */
export function groupEvents(events: AuditEventType[]): { requestId: string | null; events: AuditEventType[] }[] {
  const groups: { requestId: string | null; events: AuditEventType[] }[] = [];
  for (const event of events) {
    const last = groups.at(-1);
    if (last && event.requestId !== null && last.requestId === event.requestId) last.events.push(event);
    else groups.push({ requestId: event.requestId, events: [event] });
  }
  return groups;
}
