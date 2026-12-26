import { QueryTypes, Transaction } from 'sequelize';
import XLSX from 'xlsx';
import { sequelize } from '../db.js';
import { Project } from '../models/index.js';
import { itemRef } from './numbers.js';
import { sheet, stateLabel } from './runReport.js';

interface ListedRun {
  number: number;
  name: string;
  description: string | null;
  state: number | null;
  plan: string | null;
  /** The number of the run it is a rerun of. */
  rerunOf: number | null;
  createdAt: Date;
  /** Null for a run made before the audit trail; the same for deletedBy. */
  createdBy: string | null;
  /** The sign-off fields are null when the run isn't signed off now. */
  signedAt: Date | null;
  signedBy: string | null;
  hash: string | null;
  timesReopened: number;
  passed: number;
  failed: number;
  blocked: number;
  retest: number;
  skipped: number;
  untested: number;
  deletedAt: Date | null;
  deletedBy: string | null;
}

export interface RunList {
  projectKey: string;
  projectName: string;
  from: string;
  to: string;
  generatedAt: Date;
  generatedBy: string;
  runs: ListedRun[];
}

// Numbers are testRunCaseStatus indexes. A signed-off run counts from its signed copy, like its report.
const count = (name: string, status: number) =>
  `COALESCE((s.counts->>'${name}')::int, live.counts[${status + 1}], 0) AS ${name}`;

export const COUNT_COLUMNS = ['untested', 'passed', 'failed', 'retest', 'skipped', 'blocked'].map(count).join(', ');
/** s: the sign-off in force, if any. live: the run's cases now. */
export const COUNT_JOINS = `
  LEFT JOIN LATERAL (
    SELECT last.* FROM (
      SELECT "signedAt", "signedByLabel", hash, "reopenedAt", payload->'counts' AS counts
      FROM "runSignOffs" WHERE "runId" = r.id ORDER BY id DESC LIMIT 1
    ) last WHERE last."reopenedAt" IS NULL
  ) s ON true
  LEFT JOIN LATERAL (
    SELECT ARRAY[${[0, 1, 2, 3, 4, 5].map((status) => `COUNT(*) FILTER (WHERE status = ${status})::int`).join(', ')}] AS counts
    FROM "runCases" WHERE "runId" = r.id AND "deletedAt" IS NULL
  ) live ON true`;
/** Null for a run made before the audit trail. */
export const RUN_CREATED_BY = `(SELECT e."actorLabel" FROM "auditEvents" e
     WHERE e."entityType" = 'run' AND e."entityId" = r.id AND e.action = 'run.create' ORDER BY e.id LIMIT 1)`;

const LIST_SQL = `
  SELECT r.number, o.number AS "rerunOf", r.name, r.description, r.state, p.title AS plan, r."createdAt", r."deletedAt",
    s."signedAt", s."signedByLabel" AS "signedBy", s.hash,
    (SELECT COUNT(*)::int FROM "runSignOffs" x WHERE x."runId" = r.id AND x."reopenedAt" IS NOT NULL) AS "timesReopened",
    ${COUNT_COLUMNS},
    ${RUN_CREATED_BY} AS "createdBy",
    (SELECT e."actorLabel" FROM "auditEvents" e
     WHERE e."entityType" = 'run' AND e."entityId" = r.id AND e.action = 'run.delete' ORDER BY e.id DESC LIMIT 1) AS "deletedBy"
  FROM runs r
  LEFT JOIN plans p ON p.id = r."planId"
  LEFT JOIN runs o ON o.id = r."rerunOfRunId"${COUNT_JOINS}
  WHERE r."projectId" = :projectId
    AND r."createdAt" >= :from::date::timestamp AT TIME ZONE 'UTC'
    AND r."createdAt" < (:to::date + 1)::timestamp AT TIME ZONE 'UTC'
  ORDER BY r."createdAt", r.id`;

/** Every run created from the first to the last day (UTC, both included), deleted ones too, from one consistent snapshot. */
export async function loadRunList(projectId: number, from: string, to: string, generatedBy: string): Promise<RunList> {
  // before the snapshot: a run made after this moment may be missing, never one from well before it
  const generatedAt = new Date();
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ }, async (transaction) => {
    const project = await Project.findByPk(projectId, { attributes: ['name', 'key'], rejectOnEmpty: true, paranoid: false, transaction });
    const runs = await sequelize.query<ListedRun>(LIST_SQL, {
      replacements: { projectId, from, to }, type: QueryTypes.SELECT, transaction,
    });
    return { projectKey: project.key, projectName: project.name, from, to, generatedAt, generatedBy, runs };
  });
}

export function runListXlsx({ runs, ...list }: RunList): Buffer {
  const ref = (number: number) => itemRef(list.projectKey, 'TR', number);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet([
    ['Run ID', 'Name', 'Description', 'State', 'Plan', 'Rerun of run', 'Created (UTC)', 'Created by', 'Signed off (UTC)',
      'Signed off by', 'Fingerprint (SHA-256)', 'Times reopened', 'Cases', 'Passed', 'Failed', 'Blocked', 'Retest', 'Skipped',
      'Untested', 'Deleted (UTC)', 'Deleted by'],
    ...runs.map((r) => [
      ref(r.number), r.name, r.description, stateLabel(r.state), r.plan, r.rerunOf && ref(r.rerunOf), r.createdAt, r.createdBy ?? '-', r.signedAt,
      r.signedBy, r.hash, r.timesReopened, r.passed + r.failed + r.blocked + r.retest + r.skipped + r.untested, r.passed,
      r.failed, r.blocked, r.retest, r.skipped, r.untested, r.deletedAt, r.deletedAt && (r.deletedBy ?? '-'),
    ]),
  ], [12, 36, 36, 14, 24, 12, 20, 26, 20, 26, 66, 14, 8, 8, 8, 8, 8, 8, 10, 20, 26]), 'Runs');
  XLSX.utils.book_append_sheet(book, sheet([
    ['Project', list.projectName],
    ['From (UTC)', list.from],
    ['To (UTC)', list.to],
    ['Contents', 'Runs created in this period, including deleted runs'],
    ['Runs', runs.length],
    ['Signed off', runs.filter((r) => r.signedAt).length],
    ['Deleted', runs.filter((r) => r.deletedAt).length],
    ['File created (UTC)', list.generatedAt],
    ['File created by', list.generatedBy],
  ], [20, 60], false), 'About');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
}
