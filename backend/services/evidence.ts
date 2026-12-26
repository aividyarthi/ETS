import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import type { PassThrough, Writable } from 'stream';
import { pipeline } from 'stream/promises';
import Papa from 'papaparse';
import { Op, Transaction } from 'sequelize';
import { ZipFile } from 'yazl';
import { BRAND } from '../config/brand.js';
import { toSafeFileName } from '../config/contentDisposition.js';
import { priorities, templates, testRunCaseStatus, testTypes } from '../config/enums.js';
import { uploadDir } from '../config/upload.js';
import { sequelize } from '../db.js';
import { HttpError } from '../http/errors.js';
import { AuditEvent, Comment, Run, RunCase, RunCaseStep, RunSignOff, type User } from '../models/index.js';
import { hashFile } from './attachments.js';
import { record } from './audit.js';
import { verifyChain } from './auditVerify.js';
import { withUser } from './comments.js';
import type { WriteContext } from './context.js';
import { FORMULA } from './importFile.js';
import { loadRunReport, runReportHtml, type ReportFile, type RunReport } from './runReport.js';
import { signOffHash, type FrozenCase } from './runSignOffs.js';

type Hashed = { sha256: string; size: number };

export interface Evidence {
  projectId: number;
  report: RunReport;
  /** Newest first; the first is the active one. */
  signOffs: RunSignOff[];
  /** Without ip and userAgent. */
  events: AuditEvent[];
  auditCheck: Awaited<ReturnType<typeof verifyChain>>;
  comments: object[];
  /** The signed files as they are on disk now, by attachment id; null: missing. */
  onDisk: Map<number, Hashed | null>;
}

export interface EvidencePackage {
  files: { path: string; content: Buffer }[];
  attachments: { path: string; diskPath: string }[];
  manifestSha256: string;
  problems: string[];
}

const filesOf = (cases: FrozenCase[]) => cases.flatMap((c) => c.attachments.map((a) => ({ ...a, runCaseId: c.runCaseId, caseId: c.caseId })));

async function loadComments(cases: FrozenCase[], transaction: Transaction) {
  const runCaseIds = cases.map((c) => c.runCaseId);
  const steps = await RunCaseStep.findAll({ where: { runCaseId: runCaseIds }, paranoid: false, transaction });
  const comments = await Comment.findAll({
    where: {
      [Op.or]: [
        { commentableType: 'RunCase', commentableId: runCaseIds },
        { commentableType: 'RunCaseStep', commentableId: steps.map((s) => s.id) },
      ],
    },
    include: withUser, order: [['id', 'ASC']], transaction,
  });
  return comments.map((c) => {
    const step = c.commentableType === 'RunCaseStep' ? steps.find((s) => s.id === c.commentableId) : undefined;
    // the number in the signed copy, so the files of the package agree
    const signed = step && cases.find((x) => x.runCaseId === step.runCaseId)?.steps.find((s) => s.stepId === step.stepId);
    const author = (c as Comment & { User: User | null }).User;
    return {
      id: c.id, runCaseId: step?.runCaseId ?? c.commentableId, stepId: step?.stepId ?? null, stepNo: signed?.stepNo ?? step?.stepNo ?? null,
      author: author && { id: author.id, label: author.email }, content: c.content, createdAt: c.createdAt, updatedAt: c.updatedAt,
    };
  });
}

/** Everything the package of a signed-off run holds, the database part from one consistent snapshot. */
export async function loadEvidence(run: Run, exportedBy: string): Promise<Evidence> {
  const loaded = await sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ }, async (transaction) => {
    const signOffs = await RunSignOff.findAll({ where: { runId: run.id }, order: [['id', 'DESC']], transaction });
    const signed = signOffs[0];
    if (!signed || signed.reopenedAt) throw new HttpError(409, { error: 'Only a signed-off run can be exported as evidence.' });
    await run.reload({ transaction }); // its state may be older than the snapshot
    const report = await loadRunReport(run, exportedBy, { signed, transaction });
    const runCases = await RunCase.findAll({ where: { runId: run.id }, attributes: ['id'], paranoid: false, transaction });
    const events = await AuditEvent.findAll({
      where: { [Op.or]: [{ entityType: 'run', entityId: run.id }, { entityType: 'run_case', entityId: runCases.map((rc) => rc.id) }] },
      attributes: { exclude: ['ip', 'userAgent'] }, order: [['id', 'ASC']], transaction,
    });
    const comments = await loadComments(report.payload.cases, transaction);
    return { projectId: run.projectId, report, signOffs, events, comments };
  });
  const auditCheck = await verifyChain();
  const onDisk = new Map<number, Hashed | null>();
  for (const file of filesOf(loaded.report.payload.cases)) onDisk.set(file.id, await hashFile(file.filename));
  return { ...loaded, auditCheck, onDisk };
}

const MAX_STEM_BYTES = 120;
/** `{id}-{title}`, safe to extract on Windows, macOS and Linux. The id keeps it unique. */
function attachmentPath(id: number, title: string) {
  // \p{C}: also invisible characters, such as those that make "gnp.exe" read "exe.png"
  const safe = toSafeFileName(title).normalize('NFC').replace(/\p{C}/gu, '').replace(/[. ]+$/, '') || 'file';
  const ext = [...path.extname(safe)].slice(0, 12).join('');
  let stem = [...safe.slice(0, safe.length - path.extname(safe).length)];
  // file systems count bytes, not characters
  while (Buffer.byteLength(stem.join('')) > MAX_STEM_BYTES) stem = stem.slice(0, -1);
  // again: the cut can end on a space
  return `attachments/${id}-${stem.join('')}${ext}`.replace(/[. ]+$/, '');
}

const json = (value: unknown) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const sha256 = (content: Buffer) => createHash('sha256').update(content).digest('hex');

const toResult = (c: FrozenCase) => ({
  ...c,
  priorityName: priorities[c.priority], typeName: testTypes[c.type], templateName: templates[c.template],
  resultName: testRunCaseStatus[c.result],
  steps: c.steps.map((s) => ({ ...s, resultName: testRunCaseStatus[s.result] })),
});

function resultsCsv({ payload: { cases }, caseRefs }: RunReport) {
  const fields = ['ref', 'caseId', 'folder', 'title', 'priority', 'type', 'result', 'testedBy', 'testedAt', 'assignee', 'attachments'];
  const data = cases.map((c) => [
    caseRefs.get(c.caseId), c.caseId, c.folderPath, c.title, priorities[c.priority], testTypes[c.type], testRunCaseStatus[c.result],
    c.testedBy?.label, c.testedAt, c.assignee?.label, c.attachments.map((a) => a.title).join(', '),
  ]);
  // the mark at the start makes Excel read UTF-8
  return Buffer.from(`\uFEFF${Papa.unparse({ fields, data }, { quotes: true, escapeFormulae: FORMULA })}`);
}

const toSignOff = (row: RunSignOff) => {
  const { runId, signedByUserId, signedByLabel, signedAt, comment, payload } = row;
  return {
    id: row.id,
    // exactly what the fingerprint covers
    signed: { runId, signedByUserId, signedByLabel, signedAt, comment, payload },
    hash: row.hash,
    intact: signOffHash(row) === row.hash,
    reopened: row.reopenedAt && {
      by: { id: row.reopenedByUserId, label: row.reopenedByLabel }, at: row.reopenedAt, reason: row.reopenReason,
    },
  };
};

/** The package's small files, and which attachments go in from disk. */
export function buildPackage(evidence: Evidence): EvidencePackage {
  const { report, auditCheck, onDisk } = evidence;
  const { payload } = report;
  const problems: string[] = [];

  const signOffs = evidence.signOffs.map(toSignOff);
  for (const s of signOffs.filter((x) => !x.intact))
    problems.push(`Sign-off ${s.id} does not match its fingerprint: the stored copy was changed after sign-off.`);
  if (!auditCheck.ok) problems.push(`The audit log failed its check at event ${auditCheck.firstBrokenId}: it was changed after it was written.`);

  const reportFiles = new Map<number, ReportFile>();
  const signedFiles = filesOf(payload.cases);
  const attachments = signedFiles.map((a) => {
    const now = onDisk.get(a.id) ?? null;
    const status: ReportFile['status'] = !now ? 'missing' : !a.sha256 ? 'not_recorded' : a.sha256 === now.sha256 ? 'ok' : 'changed';
    const name = `The file "${a.title}" (attachment ${a.id}, case ${report.caseRefs.get(a.caseId)})`;
    if (status === 'missing') problems.push(`${name} is missing from the server, so it is not in this package.`);
    if (status === 'changed') problems.push(`${name} is not the file that was signed off. It is included as it is now.`);
    const file = { path: attachmentPath(a.id, a.title), status };
    reportFiles.set(a.id, file);
    return {
      path: file.path, size: now?.size ?? null, sha256: now?.sha256 ?? null, attachmentId: a.id, runCaseId: a.runCaseId,
      title: a.title, signedSha256: a.sha256 ?? null, status,
    };
  });

  const files = [
    { path: 'report.html', content: Buffer.from(runReportHtml(report, { problems, files: reportFiles })) },
    { path: 'results.csv', content: resultsCsv(report) },
    { path: 'results.json', content: json(payload.cases.map(toResult)) },
    { path: 'sign-offs.json', content: json(signOffs) },
    {
      path: 'audit-events.json',
      content: json({
        note: 'Events on this run and its cases, oldest first. The check covers the whole audit log, at export. Event hashes cannot be recomputed from this file, because the IP address and user agent they cover are left out. The event for this export is not in it.',
        check: auditCheck,
        events: evidence.events,
      }),
    },
    { path: 'comments.json', content: json({ note: 'Comments are not covered by the sign-off and can be edited after it.', comments: evidence.comments }) },
  ];
  const manifest = json({
    formatVersion: 1,
    app: BRAND.name,
    run: { id: payload.run.id, ref: report.runRef, name: payload.run.name },
    project: { id: evidence.projectId, name: report.projectName },
    signOff: { id: signOffs[0].id, hash: signOffs[0].hash },
    exportedAt: report.generatedAt,
    exportedBy: report.generatedBy,
    problems,
    files: [
      ...files.map((f) => ({ path: f.path, size: f.content.length, sha256: sha256(f.content) })),
      ...attachments,
    ],
  });
  files.push({ path: 'manifest.json', content: manifest });
  const sums = [...files.map((f) => ({ path: f.path, sha256: sha256(f.content) })), ...attachments.filter((a) => a.sha256)];
  files.push({ path: 'SHA256SUMS', content: Buffer.from(sums.map((f) => `${f.sha256}  ${f.path}\n`).join('')) });
  const included = signedFiles
    .filter((a) => onDisk.get(a.id))
    .map((a) => ({ path: attachmentPath(a.id, a.title), diskPath: path.join(uploadDir, a.filename) }));
  return { files, attachments: included, manifestSha256: sha256(manifest), problems };
}

/** Logs the export, unless the sign-off it was built from is no longer the active one. */
export async function recordExport(ctx: WriteContext, runId: number, signOffId: number, pkg: EvidencePackage): Promise<void> {
  const { transaction } = ctx;
  // a reopen takes the run FOR UPDATE, so it waits until this event is in
  const run = await Run.findByPk(runId, { transaction, lock: transaction.LOCK.SHARE });
  const latest = await RunSignOff.findOne({ where: { runId }, order: [['id', 'DESC']], attributes: ['id', 'reopenedAt'], transaction });
  if (!run || latest?.id !== signOffId || latest.reopenedAt)
    throw new HttpError(409, { error: 'This run was reopened while its evidence package was being prepared. Export it again once it is signed off.' });
  await record(ctx, {
    action: 'run.evidence_export', entityType: 'run', entityId: runId, projectId: run.projectId,
    after: { signOffId, manifestSha256: pkg.manifestSha256, problems: pkg.problems.length },
  });
}

/** Writes the ZIP; attachments go from disk, never whole into memory. A failure destroys out. The only user of yazl. */
export async function streamPackage(pkg: EvidencePackage, out: Writable): Promise<void> {
  const zip = new ZipFile();
  const zipped = zip.outputStream as PassThrough;
  let source: fs.ReadStream | undefined;
  zip.on('error', (err) => zipped.destroy(err));
  for (const f of pkg.files) zip.addBuffer(f.content, f.path);
  // not addFile: yazl leaves its file open when the download is cancelled
  for (const a of pkg.attachments) {
    zip.addReadStreamLazy(a.path, (cb) => {
      if (zipped.destroyed) return;
      source = fs.createReadStream(a.diskPath);
      source.on('error', (err) => zipped.destroy(err));
      cb(null, source);
    });
  }
  zip.end();
  try {
    await pipeline(zipped, out);
  } finally {
    source?.destroy();
  }
}
