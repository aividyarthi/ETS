import { logError } from './errorHandler';
import Config from '@/config/config';
const apiServer = Config.apiServer;

export type ApiKeyType = {
  id: number;
  name: string;
  prefix: string;
  expiresAt: string;
  lastUsedAt: string | null;
  createdAt: string;
};

async function request(jwt: string, method: string, path = '', body?: object) {
  try {
    const response = await fetch(`${apiServer}/api-keys${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status}`);
    }
    return response;
  } catch (error: unknown) {
    logError('Error with assistant keys', error);
    throw error;
  }
}

async function fetchApiKeys(jwt: string): Promise<ApiKeyType[]> {
  return (await request(jwt, 'GET')).json();
}

/** The only answer that holds the full key. */
async function createApiKey(jwt: string, name: string, days: number): Promise<ApiKeyType & { key: string }> {
  return (await request(jwt, 'POST', '', { name, days })).json();
}

async function revokeApiKey(jwt: string, id: number): Promise<void> {
  await request(jwt, 'DELETE', `/${id}`);
}

/** The command that connects Claude Code to this app, at the address the browser uses. One line, so it works in any shell. */
function connectCommand(key: string): string {
  const address = new URL(`${apiServer}/mcp`, window.location.origin).href;
  return `claude mcp add --transport http emma ${address} --header "Authorization: Bearer ${key}"`;
}

export { fetchApiKeys, createApiKey, revokeApiKey, connectCommand };
