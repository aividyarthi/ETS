import type express from 'express';
import { Op, type WhereOptions } from 'sequelize';
import { Body, Controller, Get, Path, Post, Put, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { testRunCaseStatus } from '../config/enums.js';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { RunCase } from '../models/index.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/runCases.js';
import * as steps from '../services/runCaseSteps.js';
import type { CommentWithUser } from './CommentsController.js';

export interface RunCaseRow {
  id: number;
  runId: number;
  caseId: number;
  status: number;
  assigneeUserId: number | null;
  testedByUserId: number | null;
  testedAt: Date | null;
  statusFromSteps: boolean;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

/** Both unknown, so any wrong shape gets the hand-written 400. */
interface AssigneeBody {
  runCaseIds?: unknown;
  assigneeUserId?: unknown;
}

/** Both unknown, so any wrong shape gets the hand-written 400. */
interface ResultsBody {
  runCaseIds?: unknown;
  status?: unknown;
}

/** A step's result in a run case, with its comments; removed: the step is no longer on the case. */
export interface RunCaseStepView {
  id: number;
  stepId: number;
  stepNo: number;
  stepText: string | null;
  expectedText: string | null;
  status: number;
  testedByUserId: number | null;
  testedAt: Date | null;
  testedBy: { id: number; username: string } | null;
  removed: boolean;
  comments: CommentWithUser[];
}

/** unknown, so any wrong shape gets the hand-written 400. */
interface StepResultBody {
  status?: unknown;
}

const INTERNAL = 'Internal Server Error';
const validStatus = (s: unknown): s is number => Number.isInteger(s) && (s as number) >= 0 && (s as number) < testRunCaseStatus.length;
const asView = (v: steps.RunCaseStepView) => v as unknown as RunCaseStepView;
const positiveInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

// A missing runId is answered by the runId checks (400 'runId is required').
@Route('runcases')
@Tags('runcases')
export class RunCasesController extends Controller {
  /** Add, change and delete run cases in one transaction (the editState of each entry). */
  @Post('update')
  @Security('jwt', ['reporter:runId'])
  public async updateRunCases(
    @Request() req: express.Request,
    @Query() runId: Id,
    @Body() body: service.RunCaseEdit[]
  ): Promise<(RunCaseRow | service.RunCaseEdit | undefined)[]> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updateRunCases(ctx, runId, body)));
  }

  /** Set one result on the given run cases; who and when are the caller and now. */
  @Put('results')
  @Security('jwt', ['reporter:runId'])
  public async setResults(
    @Request() req: express.Request,
    @Query() runId: Id,
    @Body() body: ResultsBody
  ): Promise<RunCaseRow[]> {
    const { runCaseIds, status } = body;
    if (!Array.isArray(runCaseIds) || runCaseIds.length === 0 || !runCaseIds.every(positiveInt)) {
      throw new HttpError(400, { error: 'runCaseIds must be a non-empty array' });
    }
    if (!validStatus(status)) throw new HttpError(400, { error: 'status must be one of 0-5' });
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.setRunCaseResults(ctx, runId, runCaseIds, status)));
  }

  @Post('assignee')
  @Security('jwt', ['manager:runId'])
  public async assignRunCases(
    @Request() req: express.Request,
    @Query() runId: Id,
    @Body() body: AssigneeBody
  ): Promise<RunCaseRow[]> {
    const { runCaseIds, assigneeUserId } = body;
    if (!Array.isArray(runCaseIds) || runCaseIds.length === 0) {
      throw new HttpError(400, { error: 'runCaseIds must be a non-empty array' });
    }
    // JSON has no undefined: absent means the key was not sent
    if (assigneeUserId === undefined) {
      throw new HttpError(400, { error: 'assigneeUserId is required (use null to clear)' });
    }
    if (assigneeUserId !== null && !positiveInt(assigneeUserId)) {
      throw new HttpError(400, { error: 'assigneeUserId must be a positive integer or null' });
    }
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.assignRunCases(ctx, runId, runCaseIds, assigneeUserId)));
  }

  @Get()
  @Security('jwt', ['visible:runId'])
  public async listRunCases(@Query() runId: Id, @Query() assigneeUserId?: string): Promise<RunCaseRow[]> {
    const where: WhereOptions<RunCase> = { runId };
    if (assigneeUserId === 'null') where.assigneeUserId = { [Op.is]: null };
    else if (assigneeUserId !== undefined) {
      const assigneeId = Number(assigneeUserId);
      if (!positiveInt(assigneeId)) {
        throw new HttpError(400, { error: 'assigneeUserId must be a positive integer or "null"' });
      }
      where.assigneeUserId = assigneeId;
    }
    return guard(INTERNAL, () => RunCase.findAll({ where }));
  }

  /** The run case's step results (every step that has a result or a comment), with their comments. */
  @Get('{runCaseId}/steps')
  @Security('jwt', ['visible:runCaseId'])
  public async listSteps(@Path() runCaseId: Id): Promise<RunCaseStepView[]> {
    return guard(INTERNAL, async () => (await steps.listSteps(runCaseId)).map(asView));
  }

  /** Set one step's result; an Untested case, or one filled in from steps, is worked out again. */
  @Put('{runCaseId}/steps/{stepId}/result')
  @Security('jwt', ['reporter:runCaseId'])
  public async setStepResult(
    @Request() req: express.Request,
    @Path() runCaseId: Id,
    @Path() stepId: Id,
    @Body() body: StepResultBody
  ): Promise<{ step: RunCaseStepView; runCase: RunCaseRow }> {
    const { status } = body;
    if (!validStatus(status)) throw new HttpError(400, { error: 'status must be one of 0-5' });
    return guard(INTERNAL, async () => {
      const result = await inWrite(req, (ctx) => steps.setStepResult(ctx, runCaseId, stepId, status));
      return { step: asView(result.step), runCase: result.runCase };
    });
  }

  /** The step's row, created as Untested if it has none: comments on a step hang on it. */
  @Post('{runCaseId}/steps/{stepId}')
  @Security('jwt', ['reporter:runCaseId'])
  public async ensureStep(
    @Request() req: express.Request,
    @Path() runCaseId: Id,
    @Path() stepId: Id
  ): Promise<RunCaseStepView> {
    return guard(INTERNAL, async () => asView(await inWrite(req, (ctx) => steps.ensureStep(ctx, runCaseId, stepId))));
  }
}
