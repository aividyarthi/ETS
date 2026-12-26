import type express from 'express';
import Papa from 'papaparse';
import {
  Body,
  Controller,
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
import { Attachment, Case, CaseStep, Folder, RunCase, Step } from '../models/index.js';
import { contentDisposition, toSafeFileName } from '../config/contentDisposition.js';
import { automationStatus, priorities, templates, testRunStatus, testTypes } from '../config/enums.js';
import { recordTogether } from '../services/audit.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/cases.js';
import { tagInclude } from '../services/cases.js';
import { FORMULA } from '../services/importFile.js';
import { itemRef } from '../services/numbers.js';
import { projectKeyOf } from '../services/projects.js';

/** A row of the cases table. */
interface CaseRow {
  id: number;
  number: number;
  title: string;
  state: number;
  priority: number;
  type: number;
  automationStatus: number;
  description: string | null;
  template: number;
  preConditions: string | null;
  expectedResults: string | null;
  externalId: string | null;
  importedAt: Date | null;
  folderId: number;
  ownerUserId: number | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface TagRef {
  id: number;
  name: string;
}

export interface CaseWithTags extends CaseRow {
  Tags: TagRef[];
}

/** A row of the case table: folder names from the root, and the newest non-untested result in a live run. */
export interface CaseTableRow extends CaseWithTags {
  owner: { id: number; username: string; avatarPath: string | null } | null;
  folderPath: string[];
  lastResult: { status: number; runId: number; runName: string; runCreatedAt: Date } | null;
}

interface RunCaseSummary {
  id: number;
  runId: number;
  status: number;
  assigneeUserId: number | null;
  commentCount: number;
}

interface ProjectCase extends CaseWithTags {
  RunCases: RunCaseSummary[];
}

interface CaseDetail extends CaseWithTags {
  Steps: {
    id: number;
    step: string;
    result: string;
    createdAt: Date;
    updatedAt: Date;
    caseSteps: { stepNo: number };
  }[];
  Attachments: {
    id: number;
    title: string;
    detail: string | null;
    filename: string;
    sha256: string | null;
    createdAt: Date;
    updatedAt: Date;
    caseAttachments: { caseId: number; attachmentId: number; createdAt: Date; updatedAt: Date };
  }[];
  RunCases: {
    id: number;
    runId: number;
    caseId: number;
    status: number;
    assigneeUserId: number | null;
    createdAt: Date;
    updatedAt: Date;
  }[];
}

/** One case of a JSON export, labels in place of the numeric codes. */
interface ExportedCase {
  id: number;
  /** HC-TC-7 */
  ref: string;
  folderId: number;
  folder: string;
  title: string;
  key: string | null;
  state: string | number;
  priority: string | number;
  type: string | number;
  automationStatus: string | number;
  description: string | null;
  template: string | number;
  preConditions: string | null;
  expectedResults: string | null;
  Steps: { step: string; expectedStepResult: string }[];
}

interface BulkDeleteBody {
  caseIds?: unknown;
}

interface MoveBody {
  caseIds?: Id[] | null;
  targetFolderId?: Id | null;
}

const INTERNAL = 'Internal Server Error';

class DryRun {
  constructor(readonly diffs: service.BulkDiff[]) {}
}
const MOVE_REQUIRED = { error: 'caseIds(array) and targetFolderId are required' };

function checkMove({ caseIds, targetFolderId }: MoveBody): { caseIds: number[]; targetFolderId: number } {
  if (!Array.isArray(caseIds) || caseIds.length === 0 || !targetFolderId) throw new HttpError(400, MOVE_REQUIRED);
  return { caseIds, targetFolderId };
}

// Static paths first: tsoa registers in declaration order, and /cases/{caseId} would answer /cases/move with a 400.
@Route('cases')
@Tags('cases')
export class CasesController extends Controller {
  /** Export a folder's cases as JSON or CSV (an attachment). */
  @Get('download')
  @Security('jwt', ['visible:folderId'])
  public async downloadCases(
    @Request() req: express.Request,
    @Query() folderId: Id,
    @Query() type?: string
  ): Promise<Record<string, ExportedCase> | undefined> {
    return guard(INTERNAL, async () => {
      if (!type) throw new HttpError(400, { error: 'download type is required' });
      const folder = await Folder.findByPk(folderId);
      if (!folder) throw new HttpError(404, 'Folder not found');
      // set on the response itself, like before: the 404/400 below carry them too
      const res = req.res as express.Response;
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Content-Disposition', contentDisposition(`${toSafeFileName(folder.name)}.${type}`));

      const rows = (await Case.findAll({
        attributes: { exclude: ['createdAt', 'updatedAt', 'importedAt'] },
        include: [
          { model: Step, through: { attributes: [] }, attributes: { exclude: ['createdAt', 'updatedAt'] } },
          { model: Folder, attributes: ['name'] },
        ],
        where: { folderId },
        order: [['id', 'ASC'], [Step, CaseStep, 'stepNo', 'ASC'], [Step, 'id', 'ASC']],
        raw: true,
      })) as unknown as RawExportRow[];
      if (rows.length === 0) throw new HttpError(404, 'No cases found');
      const key = await projectKeyOf(folder.projectId);
      const labelled = rows.map((row) => withLabels(row, key));

      if (type === 'json') return toJsonExport(labelled);
      if (type === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.send(Papa.unparse(labelled.map(toCsvRow), { quotes: true, skipEmptyLines: true, escapeFormulae: FORMULA }));
        return;
      }
      throw new HttpError(400, { error: 'Unsupported type. Use ?type=json or ?type=csv' });
    });
  }

  /** The project's cases with their run cases in one run; projectId and runId are both checked. */
  @Get('byproject')
  @Security('jwt', ['visible:projectId', 'visible:runId'])
  public async listProjectCases(
    @Query() projectId: Id,
    @Query() runId: Id,
    @Query() status?: string,
    @Query() tag?: string,
    @Query() search?: string,
    @Query() assigneeUserId?: string
  ): Promise<ProjectCase[]> {
    return guard(INTERNAL, async () => {
      const cases = await service.listProjectCases(projectId, runId, { status, tag, search, assigneeUserId });
      return cases as unknown as ProjectCase[];
    });
  }

  /** The project's cases, or a folder's with its subfolders; owner is a CSV of user ids where `null` is no owner. */
  @Get('tree')
  @Security('jwt', ['visible:projectId'])
  public async listCaseTable(
    @Query() projectId: Id,
    @Query() folderId?: Id,
    @Query() search?: string,
    @Query() priority?: string,
    @Query() type?: string,
    @Query() tag?: string,
    @Query() owner?: string
  ): Promise<{ cases: CaseTableRow[]; total: number }> {
    return guard(INTERNAL, async () => {
      const result = await service.listCaseTable(projectId, folderId ?? null, { search, priority, type, tag, owner });
      return result as unknown as { cases: CaseTableRow[]; total: number };
    });
  }

  @Put('move')
  @Security('jwt', ['developer:projectId'])
  public async moveCases(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Body() body: MoveBody
  ): Promise<{ message: string; movedCaseIds: number[]; targetFolderId: number }> {
    return guard(INTERNAL, async () => {
      const { caseIds, targetFolderId } = checkMove(body);
      await inWrite(req, (ctx) => service.moveCases(ctx, projectId, caseIds, targetFolderId));
      return { message: 'Cases moved successfully', movedCaseIds: caseIds, targetFolderId };
    });
  }

  @Post('clone')
  @Security('jwt', ['developer:projectId'])
  public async cloneCases(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Body() body: MoveBody
  ): Promise<{ message: string }> {
    return guard(INTERNAL, async () => {
      const { caseIds, targetFolderId } = checkMove(body);
      await inWrite(req, (ctx) => service.cloneCases(ctx, projectId, caseIds, targetFolderId));
      return { message: 'Cases cloned successfully' };
    });
  }

  /** One edit across many cases, all or nothing; dryRun answers the same diffs and saves nothing. */
  @Put('bulk')
  @Security('jwt', ['developer:projectId'])
  public async bulkEditCases(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Body() body: { caseIds: Id[]; changes: service.BulkChanges },
    @Query() dryRun?: boolean
  ): Promise<{ diffs: service.BulkDiff[] }> {
    return guard(INTERNAL, async () => {
      if (body.caseIds.length === 0) throw new HttpError(400, { error: 'caseIds must not be empty' });
      try {
        const diffs = await inWrite(req, async (ctx) => {
          const result = await recordTogether(ctx, (held) =>
            service.bulkEditCases(held, projectId, body.caseIds, body.changes)
          );
          // rolls the preview back, so it runs exactly the code the save runs
          if (dryRun) throw new DryRun(result);
          return result;
        });
        return { diffs };
      } catch (err) {
        if (err instanceof DryRun) return { diffs: err.diffs };
        throw err;
      }
    });
  }

  /** caseIds is unknown so anything but an array gets the hand-written 400 text. */
  @Post('bulkdelete')
  @SuccessResponse(204, 'No Content')
  @Security('jwt', ['developer:projectId'])
  public async deleteCases(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Body() body: BulkDeleteBody
  ): Promise<void> {
    const { caseIds } = body;
    if (!caseIds || !Array.isArray(caseIds)) throw new HttpError(400, 'Invalid caseIds array');
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.deleteCases(ctx, projectId, caseIds)));
  }

  @Get()
  @Security('jwt', ['visible:folderId'])
  public async listCases(
    @Query() folderId: Id,
    @Query() search?: string,
    @Query() priority?: string,
    @Query() type?: string,
    @Query() tag?: string
  ): Promise<CaseWithTags[]> {
    return guard(INTERNAL, async () => {
      const cases = await service.listCases(folderId, { search, priority, type, tag });
      return cases as unknown as CaseWithTags[];
    });
  }

  /** Required fields are optional here so a missing or null one gets the hand-written 400. */
  @Post()
  @Security('jwt', ['developer:folderId'])
  public async createCase(
    @Request() req: express.Request,
    @Query() folderId: Id,
    @Body() body: service.CaseFields
  ): Promise<CaseRow> {
    return guard({ error: 'Internal server error' }, async () => {
      const required = [body.title, body.state, body.priority, body.type, body.automationStatus, body.template];
      if (required.some((v) => v === null || v === undefined)) {
        throw new HttpError(400, {
          error: 'Title, state, priority, type, automationStatus, and template are required',
        });
      }
      return inWrite(req, (ctx) => service.createCase(ctx, folderId, body));
    });
  }

  @Get('{caseId}')
  @Security('jwt', ['visible:caseId'])
  public async showCase(@Path() caseId: Id): Promise<CaseDetail | null> {
    return guard(INTERNAL, async () => {
      // paranoid: false: a deleted case is still shown (with deletedAt) for the runs that contain it
      const testcase = await Case.findByPk(caseId, {
        paranoid: false,
        include: [
          // `as` keeps the legacy join keys (the string through-models were named caseSteps / caseAttachments)
          { model: Step, through: { as: 'caseSteps', attributes: ['stepNo'] } },
          {
            model: Attachment,
            through: { as: 'caseAttachments', attributes: ['caseId', 'attachmentId', 'createdAt', 'updatedAt'] },
          },
          tagInclude(),
          { model: RunCase },
        ],
      });
      return testcase as unknown as CaseDetail | null;
    });
  }

  @Put('{caseId}')
  @Security('jwt', ['developer:caseId'])
  public async updateCase(
    @Request() req: express.Request,
    @Path() caseId: Id,
    @Body() body: service.CaseFields
  ): Promise<CaseRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updateCase(ctx, caseId, body)));
  }

  /** The editor's Save: fields, steps and tags at once; 409 when the case changed since it was loaded. */
  @Put('{caseId}/full')
  @Security('jwt', ['developer:caseId'])
  public async saveCaseFull(
    @Request() req: express.Request,
    @Path() caseId: Id,
    @Body() body: service.CaseSave
  ): Promise<CaseDetail | null> {
    return guard(INTERNAL, async () => {
      await inWrite(req, (ctx) => service.saveCaseFull(ctx, caseId, body));
      return this.showCase(caseId);
    });
  }
}

type RawExportRow = Omit<CaseRow, 'createdAt' | 'updatedAt' | 'importedAt'> & {
  'Folder.name': string;
  'Steps.id': number | null;
  'Steps.step': string | null;
  'Steps.result': string | null;
};
type LabelledRow = Omit<RawExportRow, 'state' | 'priority' | 'type' | 'automationStatus' | 'template'> &
  Pick<ExportedCase, 'ref' | 'state' | 'priority' | 'type' | 'automationStatus' | 'template'>;

const withLabels = (c: RawExportRow, projectKey: string): LabelledRow => ({
  ...c,
  ref: itemRef(projectKey, 'TC', c.number),
  state: testRunStatus[c.state] || c.state,
  priority: priorities[c.priority] || c.priority,
  type: testTypes[c.type] || c.type,
  automationStatus: automationStatus[c.automationStatus] || c.automationStatus,
  template: templates[c.template] || c.template,
});

const caseColumns = (c: LabelledRow) => ({
  id: c.id,
  ref: c.ref,
  folderId: c.folderId,
  folder: c['Folder.name'],
  title: c.title,
  key: c.externalId,
  state: c.state,
  priority: c.priority,
  type: c.type,
  automationStatus: c.automationStatus,
  description: c.description,
  template: c.template,
  preConditions: c.preConditions,
  expectedResults: c.expectedResults,
});

// One raw row per step: group them by case id.
function toJsonExport(rows: LabelledRow[]): Record<string, ExportedCase> {
  const cases: Record<string, ExportedCase> = {};
  for (const c of rows) {
    cases[c.id] ??= { ...caseColumns(c), Steps: [] };
    if (c['Steps.id'])
      cases[c.id].Steps.push({ step: c['Steps.step'] as string, expectedStepResult: c['Steps.result'] as string });
  }
  return cases;
}

const toCsvRow = (c: LabelledRow) => ({
  ...caseColumns(c),
  step: c['Steps.step'],
  expectedStepResult: c['Steps.result'],
});
