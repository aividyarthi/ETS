import { QueryTypes } from 'sequelize';
import { sequelize } from '../db.js';
import type { User } from '../models/index.js';
import { lastResultSql } from './cases.js';
import { CLOSED_RUN_STATES } from './plans.js';
import { visibleProjects } from './projects.js';
import { COUNT_COLUMNS, COUNT_JOINS, RUN_CREATED_BY } from './runList.js';

interface ProjectPerson {
  id: number;
  username: string;
  avatarPath: string | null;
}

export interface ProjectStats {
  projectId: number;
  folders: number;
  cases: number;
  /** Cases whose last result is passed. */
  passedCases: number;
  runs: number;
  openRuns: number;
  /** At most three, the owner first. */
  people: ProjectPerson[];
  peopleCount: number;
}

export interface RunStats {
  runId: number;
  /** By status number. */
  counts: Record<number, number>;
  total: number;
  /** Null for a run made before the audit trail. */
  startedBy: string | null;
}

export interface LastSignIn {
  userId: number;
  at: Date;
}

export interface TagStats {
  tagId: number;
  cases: number;
}

const PEOPLE_SHOWN = 3;
const PASSED = 1;

const select = <T extends object>(sql: string, replacements: Record<string, unknown> = {}) =>
  sequelize.query<T>(sql, { replacements, type: QueryTypes.SELECT });

/** The numbers of the projects the user's list shows, or of one of them: one query per kind of number, however many. */
export async function projectStats(user: User, projectId?: number): Promise<ProjectStats[]> {
  const all = (await visibleProjects(user)).map((p) => p.id);
  const ids = projectId === undefined ? all : all.filter((id) => id === projectId);
  if (ids.length === 0) return [];
  type Counted = { projectId: number } & Record<string, number>;
  const [folders, cases, runs, people] = await Promise.all([
    select<Counted>(
      `SELECT "projectId", COUNT(*)::int AS folders FROM folders
       WHERE "projectId" IN (:ids) AND "deletedAt" IS NULL GROUP BY "projectId"`,
      { ids }
    ),
    select<Counted>(
      `WITH live AS (
         SELECT c.id, f."projectId" FROM cases c JOIN folders f ON f.id = c."folderId"
         WHERE f."projectId" IN (:ids) AND c."deletedAt" IS NULL AND f."deletedAt" IS NULL
       ), last AS (${lastResultSql('rc."caseId" IN (SELECT id FROM live)')})
       SELECT live."projectId", COUNT(*)::int AS cases, COUNT(*) FILTER (WHERE last.status = ${PASSED})::int AS "passedCases"
       FROM live LEFT JOIN last ON last."caseId" = live.id GROUP BY live."projectId"`,
      { ids }
    ),
    select<Counted>(
      `SELECT "projectId", COUNT(*)::int AS runs,
         COUNT(*) FILTER (WHERE state IS NULL OR state NOT IN (:closed))::int AS "openRuns"
       FROM runs WHERE "projectId" IN (:ids) AND "deletedAt" IS NULL GROUP BY "projectId"`,
      { ids, closed: CLOSED_RUN_STATES }
    ),
    select<ProjectPerson & { projectId: number; peopleCount: number }>(
      `SELECT * FROM (
         SELECT p."projectId", u.id, u.username, u.avatar_path AS "avatarPath",
           COUNT(*) OVER (PARTITION BY p."projectId")::int AS "peopleCount",
           ROW_NUMBER() OVER (PARTITION BY p."projectId" ORDER BY p.rank, u.id)::int AS place
         FROM (
           SELECT "projectId", "userId", MIN(rank) AS rank FROM (
             SELECT id AS "projectId", "userId", -1 AS rank FROM projects WHERE id IN (:ids)
             UNION ALL
             SELECT "projectId", "userId", role FROM members WHERE "projectId" IN (:ids)
           ) everyone GROUP BY "projectId", "userId"
         ) p JOIN users u ON u.id = p."userId"
       ) placed WHERE place <= ${PEOPLE_SHOWN} ORDER BY place`,
      { ids }
    ),
  ]);
  const of = (rows: Counted[], projectId: number, name: string) =>
    rows.find((r) => r.projectId === projectId)?.[name] ?? 0;
  return ids.map((projectId) => {
    const shown = people.filter((p) => p.projectId === projectId);
    return {
      projectId,
      folders: of(folders, projectId, 'folders'),
      cases: of(cases, projectId, 'cases'),
      passedCases: of(cases, projectId, 'passedCases'),
      runs: of(runs, projectId, 'runs'),
      openRuns: of(runs, projectId, 'openRuns'),
      people: shown.map(({ id, username, avatarPath }) => ({ id, username, avatarPath })),
      peopleCount: shown[0]?.peopleCount ?? 0,
    };
  });
}

/** Each live run's counts: a signed-off run's come from its signed copy, like its report. */
export async function runStats(projectId: number): Promise<RunStats[]> {
  type Row = { runId: number; startedBy: string | null } & Record<
    'untested' | 'passed' | 'failed' | 'retest' | 'skipped' | 'blocked',
    number
  >;
  const rows = await select<Row>(
    `SELECT r.id AS "runId", ${COUNT_COLUMNS}, ${RUN_CREATED_BY} AS "startedBy"
     FROM runs r ${COUNT_JOINS}
     WHERE r."projectId" = :projectId AND r."deletedAt" IS NULL ORDER BY r.id`,
    { projectId }
  );
  return rows.map(({ runId, startedBy, untested, passed, failed, retest, skipped, blocked }) => {
    const counts = [untested, passed, failed, retest, skipped, blocked];
    return { runId, counts: { ...counts }, total: counts.reduce((a, b) => a + b, 0), startedBy };
  });
}

/** Newest successful sign-in per person: of a project's owner and members, or of everyone. An API key is not a sign-in. */
export function lastSignIns(projectId?: number): Promise<LastSignIn[]> {
  const people =
    projectId === undefined
      ? ''
      : `WHERE u.id IN (SELECT "userId" FROM members WHERE "projectId" = :projectId
           UNION SELECT "userId" FROM projects WHERE id = :projectId)`;
  return select<LastSignIn>(
    // one look into the index per person, not a read of every sign-in there ever was
    `SELECT u.id AS "userId", last.at FROM users u
     CROSS JOIN LATERAL (
       SELECT "occurredAt" AS at FROM "auditEvents"
       WHERE "entityId" = u.id AND "entityType" = 'user' AND action = 'auth.sign_in'
       ORDER BY "occurredAt" DESC LIMIT 1
     ) last ${people} ORDER BY u.id`,
    { projectId }
  );
}

export function tagStats(projectId: number): Promise<TagStats[]> {
  return select<TagStats>(
    `SELECT t.id AS "tagId", COUNT(DISTINCT c.id) FILTER (WHERE f.id IS NOT NULL)::int AS cases
     FROM tags t
     LEFT JOIN "caseTags" ct ON ct."tagId" = t.id
     LEFT JOIN cases c ON c.id = ct."caseId" AND c."deletedAt" IS NULL
     LEFT JOIN folders f ON f.id = c."folderId" AND f."deletedAt" IS NULL
     WHERE t."projectId" = :projectId GROUP BY t.id ORDER BY t.id`,
    { projectId }
  );
}
