import type express from 'express';
import Papa from 'papaparse';
import { literal } from 'sequelize';
import { create } from 'xmlbuilder2';
import {
  Body,
  Controller,
  Delete,
  Get,
  Path,
  Post,
  Put,
  Query,
  Request,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Case, Folder, Plan, Run, RunCase, RunCaseStep, RunSignOff, User } from '../models/index.js';
import { isDay } from '../auth/settings.js';
import { contentDisposition, toSafeFileName } from '../config/contentDisposition.js';
import { automationStatus, priorities, testRunCaseStatus, testRunStatus, testTypes } from '../config/enums.js';
import { recordTogether } from '../services/audit.js';
import { inWrite } from '../services/context.js';
import { tagInclude } from '../services/cases.js';
import { buildPackage, loadEvidence, recordExport, streamPackage } from '../services/evidence.js';
import { FORMULA } from '../services/importFile.js';
import { itemRef } from '../services/numbers.js';
import { projectKeyOf } from '../services/projects.js';
import * as service from '../services/runs.js';
import { loadRunList, runListXlsx } from '../services/runList.js';
import { loadRunReport, runReportHtml, runReportXlsx } from '../services/runReport.js';
import * as signOffs from '../services/runSignOffs.js';
import { runStats, type RunStats } from '../services/stats.js';
import type { CaseWithTags } from './CasesController.js';
import type { RunCaseRow } from './RunCasesController.js';

interface RunRow {
  id: number;
  number: number;
  name: string;
  configurations: string | null;
  description: string | null;
  state: number | null;
  projectId: number;
  planId: number | null;
  rerunOfRunId: number | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface ExportedRunCase extends RunCaseRow {
  /** HC-TC-7 */
  ref: string;
  Case: CaseWithTags;
  testedBy: { id: number; username: string } | null;
  /** Step results, in step order. */
  RunCaseSteps: ExportedStep[];
}

/** The JSON export adds each result's name next to its number. */
type NamedStatus<T> = T & { statusName: string };
interface JsonRunCase extends NamedStatus<Omit<ExportedRunCase, 'RunCaseSteps'>> {
  RunCaseSteps: NamedStatus<ExportedStep>[];
}

interface ExportedStep {
  id: number;
  runCaseId: number;
  stepId: number;
  stepNo: number;
  stepText: string | null;
  expectedText: string | null;
  status: number;
  testedByUserId: number | null;
  testedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface SignOffView {
  id: number;
  signedBy: { id: number; label: string };
  signedAt: Date;
  comment: string | null;
}

const signOffView = (row: RunSignOff): SignOffView => ({
  id: row.id, signedBy: { id: row.signedByUserId, label: row.signedByLabel }, signedAt: row.signedAt, comment: row.comment,
});

const INTERNAL = 'Internal Server Error';
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// JUnit has passed, failed and skipped only: blocked (5) is skipped with message "blocked"; untested (0) and retest (3) are left out.
// folderOf: which cases share a suite (key), and the suite's name.
function toJUnit(runCases: ExportedRunCase[], folderOf: (rc: ExportedRunCase) => { key: string; name: string }): string {
  const byFolder = new Map<string, ExportedRunCase[]>();
  for (const rc of runCases.filter((r) => [1, 2, 4, 5].includes(r.status))) {
    const { key } = folderOf(rc);
    byFolder.set(key, [...(byFolder.get(key) ?? []), rc]);
  }
  const root = create({ version: '1.0' }).ele('testsuites');
  for (const cases of byFolder.values()) {
    const folderName = folderOf(cases[0]).name;
    const suite = root.ele('testsuite', {
      name: folderName,
      tests: cases.length,
      failures: cases.filter((c) => c.status === 2).length,
      skipped: cases.filter((c) => c.status === 4 || c.status === 5).length,
    });
    for (const rc of cases) {
      const testCase = suite.ele('testcase', { name: rc.Case.title, classname: folderName, time: '0' });
      const properties = testCase.ele('properties');
      properties.ele('property', { name: 'ref', value: rc.ref });
      if (rc.Case.deletedAt) properties.ele('property', { name: 'caseDeleted', value: 'yes' });
      if (rc.status === 2) testCase.ele('failure', { message: 'Test failed' }).txt('Test case failed.');
      else if (rc.status === 4) testCase.ele('skipped', { message: 'skipped' });
      else if (rc.status === 5) testCase.ele('skipped', { message: 'blocked' });
    }
  }
  return root.end({ prettyPrint: true });
}

// A signed-off run exports the case content that was tested. Tags, state and automation status aren't frozen: they stay live.
function applyFrozen(runCases: ExportedRunCase[], frozen: Map<number, signOffs.FrozenCase>) {
  for (const rc of runCases) {
    const f = frozen.get(rc.id);
    if (!f) continue;
    const { title, description, preConditions, expectedResults, priority, type, template } = f;
    // set, not saved
    (rc.Case as unknown as Case).set({ title, description, preConditions, expectedResults, priority, type, template });
  }
}

const named = <T extends { status: number }>(row: T) => ({ ...row, statusName: testRunCaseStatus[row.status] });

const toJsonRow = (rc: ExportedRunCase): JsonRunCase => {
  // the rows are models: plain objects first, or the spread copies their internals
  const row = (rc as unknown as RunCase).get({ plain: true }) as unknown as ExportedRunCase;
  return { ...named(row), ref: rc.ref, RunCaseSteps: row.RunCaseSteps.map(named) };
};

const toCsvRow = (rc: ExportedRunCase) => ({
  id: rc.Case.id,
  ref: rc.ref,
  title: rc.Case.title,
  state: testRunStatus[rc.Case.state] || rc.Case.state,
  priority: priorities[rc.Case.priority] || rc.Case.priority,
  type: testTypes[rc.Case.type] || rc.Case.type,
  automationStatus: automationStatus[rc.Case.automationStatus] || rc.Case.automationStatus,
  tags: rc.Case.Tags.map((tag) => tag.name).join(', '),
  status: testRunCaseStatus[rc.status] || rc.status,
  caseDeleted: rc.Case.deletedAt ? 'yes' : '',
  testedBy: rc.testedBy?.username ?? '',
  testedAt: rc.testedAt ? new Date(rc.testedAt).toISOString() : '',
});

async function sendEvidence(req: express.Request, res: express.Response, run: Run): Promise<undefined> {
  const evidence = await loadEvidence(run, req.user?.email ?? '');
  const pkg = buildPackage(evidence);
  await inWrite(req, (ctx) => recordExport(ctx, run.id, evidence.signOffs[0].id, pkg));
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', contentDisposition(`${evidence.report.runRef}-${toSafeFileName(run.name)}-evidence.zip`));
  try {
    await streamPackage(pkg, res);
  } catch (err) {
    // the connection is closed, so there is no one to answer; a cancelled download is not an error
    if ((err as NodeJS.ErrnoException).code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error(err);
  }
}

// Static paths first: tsoa registers in declaration order.
@Route('runs')
@Tags('runs')
export class RunsController extends Controller {
  /**
   * Export a run as Excel, a printable HTML report, JUnit XML, JSON or CSV (an attachment). A signed-off run exports as signed.
   * zip: the evidence package, for signed-off runs only (409 otherwise); each export goes in the audit log.
   */
  @Get('download/{runId}')
  @Security('jwt', ['visible:runId'])
  public async downloadRun(
    @Request() req: express.Request,
    @Path() runId: Id,
    @Query() type?: string
  ): Promise<JsonRunCase[] | undefined> {
    return guard(INTERNAL, async () => {
      const run = await Run.findByPk(runId);
      if (!run) throw new HttpError(404, 'Run not found');
      // set on the response itself, like before: the 400 below carries them too
      const res = req.res as express.Response;
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      if (type === 'zip') return sendEvidence(req, res, run);
      res.setHeader('Content-Disposition', contentDisposition(`${toSafeFileName(run.name)}.${type}`));

      if (type === 'xlsx' || type === 'html') {
        const report = await loadRunReport(run, req.user?.email ?? '');
        res.setHeader(
          'Content-Type',
          type === 'html' ? 'text/html; charset=utf-8' : XLSX_TYPE
        );
        res.send(type === 'html' ? runReportHtml(report) : runReportXlsx(report));
        return;
      }

      const runCases = (await RunCase.findAll({
        where: { runId },
        // paranoid: false keeps a deleted case's results in the export, marked by deletedAt
        include: [
          { model: Case, paranoid: false, include: [tagInclude()] },
          { model: User, as: 'testedBy', attributes: ['id', 'username'] },
          { model: RunCaseStep },
        ],
        order: [['id', 'ASC'], [RunCaseStep, 'stepNo', 'ASC']],
      })) as unknown as ExportedRunCase[];

      const key = await projectKeyOf(run.projectId);
      for (const rc of runCases) rc.ref = itemRef(key, 'TC', rc.Case.number);
      const signed = await signOffs.latestSignOff(run.id, true);
      const frozen = new Map((signed?.payload as signOffs.SignOffPayload | undefined)?.cases.map((c) => [c.runCaseId, c]));
      applyFrozen(runCases, frozen);

      if (type === 'xml') {
        const folderIds = [...new Set(runCases.map((rc) => rc.Case.folderId))];
        const folders = await Folder.findAll({ where: { id: folderIds }, attributes: ['id', 'name'], paranoid: false });
        res.setHeader('Content-Type', 'application/xml');
        const names = new Map(folders.map((f) => [f.id, f.name]));
        res.send(
          toJUnit(runCases, (rc) => {
            const path = frozen.get(rc.id)?.folderPath;
            return path === undefined
              ? { key: String(rc.Case.folderId), name: names.get(rc.Case.folderId) ?? '' }
              : { key: path, name: path.split('/').pop() ?? '' };
          })
        );
        return;
      }
      if (type === 'json') return runCases.map(toJsonRow);
      if (type === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.send(Papa.unparse(runCases.map(toCsvRow), { quotes: true, skipEmptyLines: true, escapeFormulae: FORMULA }));
        return;
      }
      throw new HttpError(400, { error: 'Unsupported type. Use ?type=xlsx, html, xml, json, csv or zip' });
    });
  }

  /** An Excel list of every run created from one day to another (YYYY-MM-DD, UTC, both included), deleted runs too. */
  @Get('export')
  @Security('jwt', ['visible:projectId'])
  public async exportRunList(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Query() from?: string,
    @Query() to?: string
  ): Promise<void> {
    return guard(INTERNAL, async () => {
      if (!isDay(from) || !isDay(to)) throw new HttpError(400, { error: 'from and to must be real dates (YYYY-MM-DD)' });
      if (from > to) throw new HttpError(400, { error: 'from must not be after to' });
      const list = await loadRunList(projectId, from, to, req.user?.email ?? '');
      const res = req.res as express.Response;
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Content-Disposition', contentDisposition(`runs-${toSafeFileName(list.projectName)}-${from}-to-${to}.xlsx`));
      res.setHeader('Content-Type', XLSX_TYPE);
      res.send(runListXlsx(list));
    });
  }

  /** A run and its run cases in one call: the whole project, a folder (and subfolders) or picked cases. */
  @Post('with-cases')
  @SuccessResponse(201, 'Created')
  @Security('jwt', ['reporter:projectId'])
  public async createRunWithCases(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Body() body: service.RunWithCasesBody
  ): Promise<RunRow> {
    return guard(INTERNAL, async () => {
      if (!body.name) throw new HttpError(400, { error: 'Name and projectId are required' });
      return inWrite(req, (ctx) => recordTogether(ctx, (held) => service.createRunWithCases(held, projectId, body)));
    });
  }

  /** A new run with this run's cases whose result is one of statuses, with no results yet. */
  @Post('{runId}/rerun')
  @SuccessResponse(201, 'Created')
  @Security('jwt', ['reporter:runId'])
  public async createRerun(
    @Request() req: express.Request,
    @Path() runId: Id,
    @Body() body: service.RerunBody
  ): Promise<RunRow> {
    return guard(INTERNAL, async () => {
      if (!body.name) throw new HttpError(400, { error: 'Name is required' });
      return inWrite(req, (ctx) => recordTogether(ctx, (held) => service.createRerun(held, runId, body)));
    });
  }

  /** Sign the run off: freezes its results and the case content tested, and makes it done. */
  @Post('{runId}/sign-off')
  @SuccessResponse(201, 'Created')
  @Security('jwt', ['signer:runId'])
  public async signOffRun(
    @Request() req: express.Request,
    @Path() runId: Id,
    @Body() body: { comment?: string | null }
  ): Promise<SignOffView & { hash: string }> {
    return guard(INTERNAL, async () => {
      const row = await inWrite(req, (ctx) => signOffs.signOffRun(ctx, runId, body.comment ?? null));
      return { ...signOffView(row), hash: row.hash };
    });
  }

  /** Reopen a done run with a reason; a new sign-off is needed. */
  @Post('{runId}/reopen')
  @Security('jwt', ['signer:runId'])
  public async reopenRun(
    @Request() req: express.Request,
    @Path() runId: Id,
    @Body() body: { reason?: string }
  ): Promise<{ id: number; reopenedAt: Date | null; reopenReason: string | null }> {
    return guard(INTERNAL, async () => {
      const row = await inWrite(req, (ctx) => signOffs.reopenRun(ctx, runId, body.reason ?? ''));
      return { id: row.id, reopenedAt: row.reopenedAt, reopenReason: row.reopenReason };
    });
  }

  /** The active sign-off with its frozen copy. */
  @Get('{runId}/sign-off')
  @Security('jwt', ['visible:runId'])
  public async showSignOff(
    @Path() runId: Id
  ): Promise<SignOffView & { hash: string; payload: signOffs.SignOffPayload }> {
    return guard(INTERNAL, async () => {
      const row = await signOffs.latestSignOff(runId, true);
      if (!row) throw new HttpError(404, { error: 'Run is not signed off' });
      return { ...signOffView(row), hash: row.hash, payload: row.payload as signOffs.SignOffPayload };
    });
  }

  // a missing projectId is answered by the visible:projectId check (400 'projectId is required')
  @Get()
  @Security('jwt', ['visible:projectId'])
  public async listRuns(@Query() projectId: Id): Promise<RunRow[]> {
    return guard(INTERNAL, () => Run.findAll({ where: { projectId } }));
  }

  /** Each live run's results by status number, counted as its report does, and who started it. */
  @Get('stats')
  @Security('jwt', ['visible:projectId'])
  public async runStats(@Query() projectId: Id): Promise<RunStats[]> {
    return guard(INTERNAL, () => runStats(projectId));
  }

  @Get('{runId}')
  @Security('jwt', ['visible:runId'])
  public async showRun(
    @Path() runId: Id
  ): Promise<{ run: RunRow; planNumber: number | null; signOff: SignOffView | null; statusCounts: { status: number; count: number }[] }> {
    return guard(INTERNAL, async () => {
      const run = await Run.findByPk(runId);
      if (!run) throw new HttpError(404, 'Run not found');
      const statusCounts = await RunCase.findAll({
        attributes: ['status', [literal('COUNT(*)::int'), 'count']],
        where: { runId: run.id },
        group: ['status'],
      });
      const signOff = await signOffs.latestSignOff(run.id, false);
      const plan = run.planId && (await Plan.findByPk(run.planId, { attributes: ['number'], paranoid: false }));
      return {
        run,
        planNumber: plan ? plan.number : null,
        signOff: signOff && signOffView(signOff),
        statusCounts: statusCounts as unknown as { status: number; count: number }[],
      };
    });
  }

  /** name is optional here so a missing or empty one gets the hand-written 400. */
  @Post()
  @Security('jwt', ['reporter:projectId'])
  public async createRun(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Body() body: service.RunFields
  ): Promise<RunRow> {
    return guard({ error: 'Internal server error' }, async () => {
      if (!body.name) throw new HttpError(400, { error: 'Name and projectId are required' });
      return inWrite(req, (ctx) => service.createRun(ctx, projectId, body));
    });
  }

  @Put('{runId}')
  @Security('jwt', ['reporter:runId'])
  public async updateRun(
    @Request() req: express.Request,
    @Path() runId: Id,
    @Body() body: service.RunFields
  ): Promise<RunRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updateRun(ctx, runId, body)));
  }

  @Delete('{runId}')
  @SuccessResponse(204, 'No Content')
  @Security('jwt', ['reporter:runId'])
  public async deleteRun(@Request() req: express.Request, @Path() runId: Id): Promise<void> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.deleteRun(ctx, runId)));
  }
}
