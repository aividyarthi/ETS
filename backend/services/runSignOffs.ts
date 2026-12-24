import { createHash } from 'crypto';
import { QueryTypes, Transaction } from 'sequelize';
import { sequelize } from '../db.js';
import { testRunCaseStatus } from '../config/enums.js';
import { HttpError } from '../http/errors.js';
import {
  Attachment,
  Case,
  CaseStep,
  Folder,
  Run,
  RunCase,
  RunCaseAttachment,
  RunCaseStep,
  RunSignOff,
  Step,
  User,
} from '../models/index.js';
import { hashFile } from './attachments.js';
import { canonicalJson, record } from './audit.js';
import { folderPath } from './cases.js';
import type { WriteContext } from './context.js';

/** A user as they were at sign-off: label is their email then. */
export type Person = { id: number; label: string } | null;

export interface FrozenStep {
  stepId: number;
  stepNo: number;
  step: string | null;
  expected: string | null;
  result: number;
  testedBy: Person;
  testedAt: string | null;
  /** The step is no longer on the case; its copied text and result stay. */
  removed: boolean;
}

export interface FrozenCase {
  runCaseId: number;
  caseId: number;
  folderPath: string;
  title: string;
  description: string | null;
  preConditions: string | null;
  expectedResults: string | null;
  priority: number;
  type: number;
  template: number;
  result: number;
  statusFromSteps: boolean;
  testedBy: Person;
  testedAt: string | null;
  assignee: Person;
  steps: FrozenStep[];
  /** sha256: absent in copies frozen before hashes were kept; null only in an open run's live copy. */
  attachments: { id: number; title: string; filename: string; sha256?: string | null }[];
}

type Counts = { untested: number; passed: number; failed: number; blocked: number; retest: number; skipped: number };

export interface SignOffPayload {
  run: { id: number; name: string; description: string | null; planId: number | null; rerunOfRunId: number | null };
  counts: Counts;
  cases: FrozenCase[];
}

type Hashed = { runId: number; signedByUserId: number; signedByLabel: string; signedAt: Date; comment: string | null; payload: object };

/** sha256 over exactly what a sign-off certifies; anyone holding the row can recompute it. */
export function signOffHash(row: Hashed): string {
  const { runId, signedByUserId, signedByLabel, signedAt, comment, payload } = row;
  const fields = { runId, signedByUserId, signedByLabel, signedAt: signedAt.toISOString(), comment, payload };
  return createHash('sha256').update(canonicalJson(fields)).digest('hex');
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

async function lockRun(ctx: WriteContext, runId: number) {
  const run = await Run.findByPk(runId, { transaction: ctx.transaction, lock: ctx.transaction.LOCK.UPDATE });
  if (!run) throw new HttpError(404, 'Run not found');
  return run;
}

// Audit events, not testedBy: a result someone later overwrote, a Reset, or one on a since-removed run case still counts.
async function setResultsIn(ctx: WriteContext, runId: number) {
  const hits = await sequelize.query(
    `SELECT 1 FROM "auditEvents" e JOIN "runCases" rc ON rc.id = e."entityId"
     WHERE e."entityType" = 'run_case' AND e.action IN ('run_case.status_change', 'run_case_step.status_change')
       AND e."actorType" = 'user' AND e."actorId" = :actorId AND rc."runId" = :runId LIMIT 1`,
    { replacements: { actorId: ctx.actor.id, runId }, type: QueryTypes.SELECT, transaction: ctx.transaction }
  );
  return hits.length > 0;
}

type CaseStepWithStep = CaseStep & { Step: Step };

const findCaseSteps = (runCases: RunCase[], transaction: Transaction) =>
  CaseStep.findAll({ where: { caseId: runCases.map((rc) => rc.caseId) }, include: [Step], transaction }) as Promise<CaseStepWithStep[]>;

/** Untested rows, not saved, for live steps that have none. */
async function missingStepRows(runCases: RunCase[], caseSteps: CaseStepWithStep[], transaction: Transaction) {
  const existing = await RunCaseStep.findAll({ where: { runCaseId: runCases.map((rc) => rc.id) }, transaction });
  const have = new Set(existing.map((r) => `${r.runCaseId}:${r.stepId}`));
  return runCases.flatMap((rc) =>
    caseSteps
      .filter((cs) => cs.caseId === rc.caseId && !have.has(`${rc.id}:${cs.stepId}`))
      .map((cs) => ({ runCaseId: rc.id, stepId: cs.stepId, stepNo: cs.stepNo, stepText: cs.Step.step, expectedText: cs.Step.result }))
  );
}

/** unsaved: step rows to count in although they aren't in the database (the report of an open run). */
async function buildPayload(
  transaction: Transaction,
  run: Run,
  runCases: RunCase[],
  caseSteps: CaseStepWithStep[],
  unsaved: RunCaseStep[] = []
): Promise<SignOffPayload> {
  const rcIds = runCases.map((rc) => rc.id);
  // a deleted case (and its deleted folders) still shows in the run, so it is frozen too
  const cases = await Case.findAll({ where: { id: runCases.map((rc) => rc.caseId) }, paranoid: false, transaction });
  const folders = await Folder.findAll({ where: { projectId: run.projectId }, paranoid: false, transaction });
  const saved = await RunCaseStep.findAll({ where: { runCaseId: rcIds }, transaction });
  const stepRows = [...saved, ...unsaved];
  const links = await RunCaseAttachment.findAll({ where: { runCaseId: rcIds }, order: [['attachmentId', 'ASC']], transaction });
  const attachments = await Attachment.findAll({ where: { id: links.map((l) => l.attachmentId) }, transaction });
  const userIds = [...runCases, ...stepRows].flatMap((r) => [r.testedByUserId, 'assigneeUserId' in r ? r.assigneeUserId : null]);
  const users = await User.findAll({ where: { id: userIds.filter((id): id is number => id != null) }, attributes: ['id', 'email'], transaction });

  const person = (id: number | null): Person => {
    const user = id == null ? undefined : users.find((u) => u.id === id);
    return user ? { id: user.id, label: user.email } : null;
  };
  const foldersById = new Map(folders.map((f) => [f.id, f]));

  const counts: Counts = { untested: 0, passed: 0, failed: 0, blocked: 0, retest: 0, skipped: 0 };
  const frozen = runCases.map((rc): FrozenCase => {
    counts[testRunCaseStatus[rc.status] as keyof Counts]++;
    const c = cases.find((x) => x.id === rc.caseId) as Case;
    // a row keeps the number its step had when the result was set; the case may have moved it since
    const numberOnCase = new Map(caseSteps.filter((cs) => cs.caseId === rc.caseId).map((cs) => [cs.stepId, cs.stepNo]));
    return {
      runCaseId: rc.id, caseId: c.id, folderPath: folderPath(foldersById, c.folderId).join('/'), title: c.title, description: c.description,
      preConditions: c.preConditions, expectedResults: c.expectedResults, priority: c.priority, type: c.type,
      template: c.template, result: rc.status, statusFromSteps: rc.statusFromSteps, testedBy: person(rc.testedByUserId),
      testedAt: iso(rc.testedAt), assignee: person(rc.assigneeUserId),
      steps: stepRows.filter((s) => s.runCaseId === rc.id).map((s) => ({
        stepId: s.stepId, stepNo: numberOnCase.get(s.stepId) ?? s.stepNo, step: s.stepText, expected: s.expectedText, result: s.status,
        testedBy: person(s.testedByUserId), testedAt: iso(s.testedAt), removed: !numberOnCase.has(s.stepId),
      })).sort((a, b) => a.stepNo - b.stepNo || a.stepId - b.stepId),
      attachments: links
        .filter((l) => l.runCaseId === rc.id)
        .flatMap((l) => attachments.filter((a) => a.id === l.attachmentId))
        .map((a) => ({ id: a.id, title: a.title, filename: a.filename, sha256: a.sha256 })),
    };
  });
  const { id, name, description, planId, rerunOfRunId } = run;
  return { run: { id, name, description, planId, rerunOfRunId }, counts, cases: frozen };
}

/** What a sign-off would freeze right now. Reads only, from one consistent snapshot. */
export function livePayload(run: Run): Promise<SignOffPayload> {
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ }, async (transaction) => {
    const runCases = await RunCase.findAll({ where: { runId: run.id }, order: [['id', 'ASC']], transaction });
    const caseSteps = await findCaseSteps(runCases, transaction);
    const missing = await missingStepRows(runCases, caseSteps, transaction);
    return buildPayload(transaction, run, runCases, caseSteps, RunCaseStep.bulkBuild(missing.map((m) => ({ ...m, status: 0 }))));
  });
}

/** Refuse files that are gone or differ from their upload; a file without an upload hash gets today's. */
async function checkFiles({ cases }: SignOffPayload) {
  const bad: string[] = [];
  for (const file of cases.flatMap((c) => c.attachments)) {
    const now = await hashFile(file.filename);
    if (!now || (file.sha256 && file.sha256 !== now.sha256)) bad.push(`"${file.title}"`);
    else file.sha256 = now.sha256;
  }
  if (!bad.length) return;
  const text = bad.length === 1
    ? 'is missing or was changed after upload. Remove it or upload it again, then sign off.'
    : 'are missing or were changed after upload. Remove them or upload them again, then sign off.';
  throw new HttpError(409, { error: `${bad.join(', ')} ${text}` });
}

/** Freeze and fingerprint the run's results and the case content tested, then make the run done. */
export async function signOffRun(ctx: WriteContext, runId: number, comment: string | null): Promise<RunSignOff> {
  const { transaction } = ctx;
  // FOR UPDATE waits for result writes holding the run FOR SHARE: none lands between the payload read and done
  const run = await lockRun(ctx, runId);
  if (run.state === 4) throw new HttpError(409, { error: 'This run is already signed off.' });
  if (await setResultsIn(ctx, runId))
    throw new HttpError(409, { error: 'You set results in this run, so another manager must sign it off.' });

  const runCases = await RunCase.findAll({ where: { runId }, order: [['id', 'ASC']], transaction });
  const caseSteps = await findCaseSteps(runCases, transaction);
  // saved, so step comments keep working on the locked run
  const missing = await missingStepRows(runCases, caseSteps, transaction);
  if (missing.length) await RunCaseStep.bulkCreate(missing, { transaction });
  const payload = await buildPayload(transaction, run, runCases, caseSteps);
  await checkFiles(payload);

  const fields = {
    runId, signedByUserId: ctx.actor.id as number, signedByLabel: ctx.actor.label, signedAt: new Date(),
    comment: comment?.trim() ? comment : null, payload,
  };
  const hash = signOffHash(fields);
  const row = await RunSignOff.create({ ...fields, projectId: run.projectId, hash }, { transaction });
  await run.update({ state: 4 }, { transaction });
  await record(ctx, {
    action: 'run.sign_off', entityType: 'run', entityId: runId, projectId: run.projectId,
    after: { signOffId: row.id, hash, comment: fields.comment, counts: payload.counts, stepRowsCreated: missing.length },
  });
  return row;
}

/** Record why the run is reopened on its latest sign-off and make it in progress again; the frozen copy stays. */
export async function reopenRun(ctx: WriteContext, runId: number, reason: string): Promise<RunSignOff> {
  const { transaction } = ctx;
  const run = await lockRun(ctx, runId);
  const trimmed = (reason ?? '').trim();
  if (!trimmed) throw new HttpError(400, { error: 'reason is required' });
  if (run.state !== 4) throw new HttpError(409, { error: 'This run is not signed off.' });
  const latest = (await RunSignOff.findOne({ where: { runId }, order: [['id', 'DESC']], transaction })) as RunSignOff;
  await latest.update(
    { reopenedByUserId: ctx.actor.id, reopenedByLabel: ctx.actor.label, reopenedAt: new Date(), reopenReason: trimmed },
    { transaction }
  );
  await run.update({ state: 1 }, { transaction });
  await record(ctx, {
    action: 'run.reopen', entityType: 'run', entityId: runId, projectId: run.projectId,
    after: { signOffId: latest.id, reason: trimmed },
  });
  return latest;
}

/** The run's active sign-off (its latest, unless reopened), or null. */
export async function latestSignOff(runId: number, withPayload: boolean): Promise<RunSignOff | null> {
  const row = await RunSignOff.findOne({
    where: { runId },
    order: [['id', 'DESC']],
    attributes: withPayload ? undefined : { exclude: ['payload'] },
  });
  return row && !row.reopenedAt ? row : null;
}
