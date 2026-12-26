import type { Transaction } from 'sequelize';
import XLSX from 'xlsx';
import { BRAND } from '../config/brand.js';
import { priorities, testRunCaseStatus, testRunStatus, testTypes } from '../config/enums.js';
import { AuditEvent, Case, Project, type Run, type RunSignOff } from '../models/index.js';
import { itemRef } from './numbers.js';
import { latestSignOff, livePayload, signOffHash, type FrozenCase, type SignOffPayload } from './runSignOffs.js';

export interface RunReport {
  /** HC-TR-7. Looked up, not signed: a sign-off covers the ids, and numbers never change. */
  runRef: string;
  /** HC-TC-7 by case id, deleted cases too. */
  caseRefs: Map<number, string>;
  projectName: string;
  state: string;
  createdAt: Date;
  /** Null for a run made before the audit trail. */
  createdBy: string | null;
  generatedAt: Date;
  generatedBy: string;
  /** Null: not signed off, so payload is the live run. */
  signOff: { by: string; at: Date; comment: string | null; hash: string; intact: boolean } | null;
  payload: SignOffPayload;
}

const PASSED = 1;
// Failed, Blocked, Retest, Skipped, Passed, Untested
const SUMMARY_ORDER = [2, 5, 3, 4, 1, 0];
const TYPE_LABELS: Record<string, string> = { smokeSanity: 'Smoke & Sanity', endToEnd: 'End-to-end' };
const STATE_LABELS: Record<string, string> = { inProgress: 'In progress', underReview: 'Under review' };

const capital = (s: string | undefined) => (s ? s[0].toUpperCase() + s.slice(1) : '');
/** state is null in runs made without one: they are new. */
export const stateLabel = (state: number | null) => STATE_LABELS[testRunStatus[state ?? 0]] ?? capital(testRunStatus[state ?? 0]);
const resultLabel = (result: number) => capital(testRunCaseStatus[result]);
const typeLabel = (type: number) => TYPE_LABELS[testTypes[type]] ?? capital(testTypes[type]);
const byFolder = (cases: FrozenCase[]) =>
  [...cases].sort((a, b) => a.folderPath.localeCompare(b.folderPath, 'en', { numeric: true }) || a.runCaseId - b.runCaseId);

/** The run as signed off, or as it is now when it isn't signed off. from: a sign-off already read, and its transaction. */
export async function loadRunReport(
  run: Run,
  generatedBy: string,
  from?: { signed: RunSignOff; transaction: Transaction }
): Promise<RunReport> {
  const signed = from ? from.signed : await latestSignOff(run.id, true);
  const transaction = from?.transaction;
  const payload = signed ? (signed.payload as SignOffPayload) : await livePayload(run);
  const [project, cases, created] = await Promise.all([
    Project.findByPk(run.projectId, { attributes: ['name', 'key'], rejectOnEmpty: true, paranoid: false, transaction }),
    Case.findAll({ where: { id: payload.cases.map((c) => c.caseId) }, attributes: ['id', 'number'], paranoid: false, transaction }),
    AuditEvent.findOne({ where: { entityType: 'run', entityId: run.id, action: 'run.create' }, attributes: ['actorLabel'], transaction }),
  ]);
  return {
    runRef: itemRef(project.key, 'TR', run.number),
    caseRefs: new Map(cases.map((c) => [c.id, itemRef(project.key, 'TC', c.number)])),
    projectName: project.name,
    state: stateLabel(run.state),
    createdAt: run.createdAt,
    createdBy: created?.actorLabel ?? null,
    generatedAt: new Date(),
    generatedBy,
    signOff: signed && {
      by: signed.signedByLabel, at: signed.signedAt, comment: signed.comment, hash: signed.hash,
      intact: signOffHash(signed) === signed.hash,
    },
    payload,
  };
}

function summary({ payload }: RunReport) {
  const total = payload.cases.length;
  const count = (result: number) => payload.cases.filter((c) => c.result === result).length;
  const done = total - count(0);
  // rounded down, so 100% always means every case has a result
  const percent = (n: number) => (total ? Math.floor((n * 100) / total) : 0);
  return {
    total, done, complete: percent(done),
    rows: SUMMARY_ORDER.map((result) => ({ result, label: resultLabel(result), count: count(result), percent: percent(count(result)) })),
  };
}

const FINGERPRINT_OK = 'Checked: matches the signed copy';
const FINGERPRINT_BAD = 'DOES NOT MATCH: the stored copy was changed after sign-off';

// ---- Excel

const MAX_CELL = 32767;
const CUT = '… [cut: see the report]';
// Excel refuses longer cells. Strings are stored as text cells, so a value like "=1+1" never runs as a formula.
const cell = (v: string | null) => (v && v.length > MAX_CELL ? v.slice(0, MAX_CELL - CUT.length) + CUT : (v ?? ''));
const day = (iso: string | null) => (iso ? new Date(iso) : '');

export function sheet(rows: unknown[][], widths: number[], filter = true) {
  const ws = XLSX.utils.aoa_to_sheet(
    rows.map((row) => row.map((v) => (typeof v === 'string' ? cell(v) : v))),
    { UTC: true, cellDates: true, dateNF: 'yyyy-mm-dd hh:mm:ss' }
  );
  ws['!cols'] = widths.map((wch) => ({ wch }));
  if (filter) ws['!autofilter'] = { ref: ws['!ref'] as string };
  return ws;
}

export function runReportXlsx(report: RunReport): Buffer {
  const { payload, signOff } = report;
  const cases = byFolder(payload.cases);
  const ref = (c: FrozenCase) => report.caseRefs.get(c.caseId);
  const s = summary(report);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet([
    ['Project', report.projectName],
    ['Run', payload.run.name],
    ['Run ID', report.runRef],
    ['Description', payload.run.description],
    ['State', report.state],
    ['Run created (UTC)', report.createdAt],
    ['Run created by', report.createdBy ?? '-'],
    ['Report created (UTC)', report.generatedAt],
    ['Report created by', report.generatedBy],
    [],
    ...(signOff
      ? [
          ['Signed off by', signOff.by],
          ['Signed off (UTC)', signOff.at],
          ['Sign-off comment', signOff.comment],
          ['Fingerprint (SHA-256)', signOff.hash],
          ['Fingerprint check', signOff.intact ? FINGERPRINT_OK : FINGERPRINT_BAD],
        ]
      : [['Signed off', 'No. These are live results and can still change.']]),
    [],
    ['Cases', s.total],
    ['Complete', `${s.complete}%`],
    ...s.rows.map((r) => [r.label, r.count]),
  ], [24, 70], false), 'Summary');
  XLSX.utils.book_append_sheet(book, sheet([
    ['Case ID', 'Folder', 'Title', 'Priority', 'Type', 'Result', 'Tested by', 'Tested at (UTC)', 'Assignee',
      'Description', 'Precondition', 'Expected result', 'Attachments'],
    ...cases.map((c) => [
      ref(c), c.folderPath, c.title, capital(priorities[c.priority]), typeLabel(c.type), resultLabel(c.result),
      c.testedBy?.label, day(c.testedAt), c.assignee?.label, c.description, c.preConditions, c.expectedResults,
      c.attachments.map((a) => a.title).join(', '),
    ]),
  ], [12, 24, 44, 10, 14, 10, 26, 20, 26, 30, 30, 30, 24]), 'Results');
  XLSX.utils.book_append_sheet(book, sheet([
    ['Case ID', 'Case title', 'Step', 'Action', 'Expected result', 'Result', 'Tested by', 'Tested at (UTC)', 'Removed from case'],
    ...cases.flatMap((c) => c.steps.map((st) => [
      ref(c), c.title, st.stepNo, st.step, st.expected, resultLabel(st.result), st.testedBy?.label, day(st.testedAt),
      st.removed ? 'yes' : '',
    ])),
  ], [12, 44, 6, 44, 44, 10, 26, 20, 18]), 'Steps');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx', compression: true }) as Buffer;
}

// ---- HTML

/** Markup that is already safe. Everything else html`` receives is escaped. */
class Html {
  constructor(readonly text: string) {}
}
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const render = (v: unknown): string =>
  v instanceof Html ? v.text
    : Array.isArray(v) ? v.map(render).join('')
      : v == null || v === false ? '' : String(v).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
const html = (parts: TemplateStringsArray, ...values: unknown[]) =>
  new Html(parts.reduce((out, part, i) => out + render(values[i - 1]) + part));

// UTC and labelled: the same report reads the same for everyone
const time = (d: Date | string | null) => (d ? `${new Date(d).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '-');
const chip = (result: number) => html`<span class="chip r${result}">${resultLabel(result)}</span>`;
const block = (label: string, text: string | null) =>
  text?.trim() ? html`<div class="field"><b>${label}</b><div class="text">${text}</div></div>` : null;

const CSS = `
*{box-sizing:border-box}
body{font:13px/1.45 system-ui,"Segoe UI",Roboto,Arial,sans-serif;color:#18181b;background:#fff;max-width:900px;margin:0 auto;padding:24px;
  -webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:30px;margin:4px 0}h2{font-size:19px;margin:32px 0 10px}h3{font-size:14px;margin:22px 0 6px;padding:6px 8px;background:#f4f4f5}
h4{font-size:14px;margin:0}
.muted{color:#52525b}.text{white-space:pre-wrap;overflow-wrap:anywhere}.hash{font-family:ui-monospace,Consolas,monospace;font-size:11px;overflow-wrap:anywhere}
.hint{background:#eff6ff;border:1px solid #bfdbfe;padding:8px 12px;margin-bottom:24px}
.box{border:1px solid #d4d4d8;border-left:5px solid #15803d;padding:12px 16px;margin:20px 0}.box.warn{border-left-color:#b45309}.box.bad{border-left-color:#b91c1c}
table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:5px 8px;border-bottom:1px solid #e4e4e7;overflow-wrap:anywhere}
th{font-size:11px;color:#52525b}th:first-child,td:first-child{white-space:nowrap;overflow-wrap:normal}thead{display:table-header-group}tr{break-inside:avoid}
dl{display:grid;grid-template-columns:170px 1fr;gap:4px 12px;margin:16px 0}dt{color:#52525b}dd{margin:0;overflow-wrap:anywhere}
.chip{display:inline-block;border:1px solid;border-radius:4px;padding:0 6px;font-size:12px;font-weight:600;white-space:nowrap}
.r0{color:#52525b}.r1{color:#15803d}.r2{color:#b91c1c}.r3{color:#7e22ce}.r4{color:#52525b}.r5{color:#b45309}
.case{border-top:1px solid #d4d4d8;padding:12px 8px}.head{display:flex;gap:10px;align-items:baseline;break-after:avoid}.head h4{flex:1;overflow-wrap:anywhere}
.field{margin-top:8px}h2,h3{break-after:avoid}
@media print{.hint{display:none}body{padding:0;max-width:none}.cover{min-height:90vh}.page{break-before:page}@page{margin:15mm}}`;

/** A signed file in the evidence ZIP. not_recorded: signed off before file hashes were kept. */
export interface ReportFile {
  path: string;
  status: 'ok' | 'changed' | 'missing' | 'not_recorded';
}
/** What the report inside an evidence ZIP adds; files by attachment id. */
export interface ReportEvidence {
  problems: string[];
  files: Map<number, ReportFile>;
}

const FILE_NOTES = {
  ok: '',
  changed: ' (NOT the file that was signed off)',
  missing: ' (missing, not in this package)',
  not_recorded: ' (no hash was recorded at sign-off)',
};
const fileLinks = (c: FrozenCase, files: ReportEvidence['files']) =>
  c.attachments.length > 0 && html`<div class="field"><b>Attachments</b>${c.attachments.map((a) => {
    const { path, status } = files.get(a.id) as ReportFile;
    const href = path.split('/').map(encodeURIComponent).join('/');
    return html`<div class="text">${status === 'missing' ? a.title : html`<a href="${href}">${a.title}</a>`}${FILE_NOTES[status]}</div>`;
  })}</div>`;

const problemBox = ({ problems }: ReportEvidence) =>
  problems.length > 0 && html`<div class="box bad"><b>Problems found when this package was made (${problems.length})</b>
<ul>${problems.map((p) => html`<li class="text">${p}</li>`)}</ul></div>`;

const howToCheck = ({ files }: ReportEvidence) => html`<h2 class="page">How to check this package</h2>
<ol><li>Extract the whole ZIP and open a terminal in its folder.</li>
<li>Linux: run <code>sha256sum -c SHA256SUMS</code>. Mac: run <code>shasum -a 256 -c SHA256SUMS</code>. Windows: compare <code>Get-FileHash</code> of a file with its line in SHA256SUMS. Every file must match.</li>
<li>That shows the package is complete and undamaged, but not who made it: someone could change a file and its hash together. To check that this is the package ${BRAND.name} exported, ask for the run’s history. Its “Evidence package exported” entry holds the SHA-256 of manifest.json, which must equal the one in SHA256SUMS.</li></ol>
<p>Both checks rely on trusting the ${BRAND.name} server and its database. The package has no digital signature or outside timestamp.</p>
<p>Comments (comments.json) are not covered by the sign-off.</p>${
    [...files.values()].some((f) => f.status === 'not_recorded') &&
    html`<p>This run was signed off before file hashes were kept, so the package can’t show whether files marked “no hash was recorded at sign-off” changed since.</p>`}`;

function caseHtml(c: FrozenCase, ref: string | undefined, evidence?: ReportEvidence) {
  return html`<section class="case">
<div class="head"><span class="muted">${ref}</span><h4>${c.title}</h4>${chip(c.result)}</div>
<div class="muted">${c.testedBy ? html`Tested by ${c.testedBy.label}, ${time(c.testedAt)}` : 'Not tested'}${
    c.assignee && html` · Assigned to ${c.assignee.label}`} · Priority: ${capital(priorities[c.priority])} · Type: ${typeLabel(c.type)}</div>
${block('Description', c.description)}${block('Precondition', c.preConditions)}${block('Expected result', c.expectedResults)}
${c.steps.length > 0 && html`<table class="field"><thead><tr><th>#</th><th>Step</th><th>Expected result</th><th>Result</th><th>Tested by</th></tr></thead><tbody>
${c.steps.map((s) => html`<tr><td>${s.stepNo}</td><td class="text">${s.step}${s.removed && html`<div class="muted">(later removed from the case)</div>`}</td>
<td class="text">${s.expected}</td><td>${chip(s.result)}</td><td>${s.testedBy && html`${s.testedBy.label}<br>${time(s.testedAt)}`}</td></tr>`)}</tbody></table>`}
${evidence ? fileLinks(c, evidence.files) : block('Attachments', c.attachments.map((a) => a.title).join(', '))}
</section>`;
}

/** A self-contained page: no scripts, nothing loaded. The browser's print dialog makes the PDF. evidence: only inside the ZIP. */
export function runReportHtml(report: RunReport, evidence?: ReportEvidence): string {
  const { payload, signOff } = report;
  const cases = byFolder(payload.cases);
  const notPassed = cases.filter((c) => c.result !== PASSED);
  const s = summary(report);
  const folders = [...new Set(cases.map((c) => c.folderPath))];
  return html`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test run report: ${payload.run.name}</title><style>${new Html(CSS)}</style></head><body>
<div class="hint">To save this report as a PDF, press Ctrl+P (⌘P on a Mac) and choose “Save as PDF”.</div>${evidence && problemBox(evidence)}
<header class="cover"><div class="muted">${BRAND.name} · Test run report</div>
<h1>${payload.run.name}</h1>
${payload.run.description && html`<p class="text">${payload.run.description}</p>`}
<dl><dt>Project</dt><dd>${report.projectName}</dd>
<dt>Run ID</dt><dd>${report.runRef}</dd>
<dt>State</dt><dd>${report.state}</dd>
<dt>Run created</dt><dd>${time(report.createdAt)} by ${report.createdBy ?? '-'}</dd>
<dt>Report created</dt><dd>${time(report.generatedAt)} by ${report.generatedBy}</dd></dl>
${signOff
    ? html`<div class="box${!signOff.intact && ' bad'}"><b>Signed off</b> by ${signOff.by}, ${time(signOff.at)}
${signOff.comment && html`<div class="text">${signOff.comment}</div>`}
<div class="field muted">Results and test cases are shown as they were at sign-off.</div>
<div class="field"><b>Fingerprint (SHA-256)</b><div class="hash">${signOff.hash}</div>${signOff.intact ? FINGERPRINT_OK : html`<b>${FINGERPRINT_BAD}</b>`}</div></div>`
    : html`<div class="box warn"><b>Not signed off.</b> Results and test cases are shown as they are now and can still change.</div>`}
</header>
<main><h2 class="page">Status summary</h2>
<p><b>${s.complete}% complete</b>: ${s.done} of ${s.total} cases have a result.</p>
<table><thead><tr><th>Result</th><th>Cases</th><th>Share</th></tr></thead><tbody>
${s.rows.map((r) => html`<tr><td>${chip(r.result)}</td><td>${r.count}</td><td>${r.percent}%</td></tr>`)}</tbody></table>
<h2>Not passed (${notPassed.length})</h2>
${notPassed.length
    ? html`<table><thead><tr><th>ID</th><th>Title</th><th>Result</th><th>Tested by</th><th>Tested at</th></tr></thead><tbody>
${notPassed.map((c) => html`<tr><td>${report.caseRefs.get(c.caseId)}</td><td>${c.title}</td><td>${chip(c.result)}</td><td>${c.testedBy?.label ?? '-'}</td><td>${time(c.testedAt)}</td></tr>`)}</tbody></table>`
    : html`<p>${s.total ? 'Every case passed.' : 'This run has no cases.'}</p>`}
<h2 class="page">All results (${s.total})</h2>
${folders.map((f) => html`<h3>${f || '(no folder)'}</h3>${cases.filter((c) => c.folderPath === f).map((c) => caseHtml(c, report.caseRefs.get(c.caseId), evidence))}`)}${evidence && howToCheck(evidence)}
</main></body></html>`.text;
}
