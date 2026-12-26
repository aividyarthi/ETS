import Config from '@/config/config';
import type { LastSignIn, ProjectStats, RunStats, TagStats } from '@/types/stats';

const apiServer = Config.apiServer;

async function fetchById<T>(jwt: string, path: string, id: (row: T) => number): Promise<Map<number, T>> {
  const response = await fetch(`${apiServer}${path}`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
  });
  if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
  const rows: T[] = await response.json();
  return new Map(rows.map((row) => [id(row), row]));
}

/** Of every project in the user's list, or of one. */
export const fetchProjectStats = (jwt: string, projectId?: number) =>
  fetchById<ProjectStats>(
    jwt,
    projectId === undefined ? '/projects/stats' : `/projects/stats?projectId=${projectId}`,
    (row) => row.projectId
  );

export const fetchRunStats = (jwt: string, projectId: number) =>
  fetchById<RunStats>(jwt, `/runs/stats?projectId=${projectId}`, (row) => row.runId);

/** Of a project's people, for its managers; without a project of everyone, for administrators. */
export const fetchLastSignIns = (jwt: string, projectId?: number) =>
  fetchById<LastSignIn>(
    jwt,
    projectId === undefined ? '/users/last-sign-in' : `/members/last-sign-in?projectId=${projectId}`,
    (row) => row.userId
  );

export const fetchTagStats = (jwt: string, projectId: number) =>
  fetchById<TagStats>(jwt, `/tags/stats?projectId=${projectId}`, (row) => row.tagId);
