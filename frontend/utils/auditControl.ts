import Config from '@/config/config';
import type { AuditEventType, HistoryEntityType } from '@/types/audit';
const apiServer = Config.apiServer;

async function fetchHistory(jwt: string, entityType: HistoryEntityType, entityId: number): Promise<AuditEventType[]> {
  const url = `${apiServer}/history?entityType=${entityType}&entityId=${entityId}`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${jwt}` } });
  if (!response.ok) {
    throw new Error(`HTTP error! Status: ${response.status}`);
  }
  return response.json();
}

export { fetchHistory };
