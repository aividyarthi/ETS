import type express from 'express';
import { Op, type WhereOptions } from 'sequelize';
import { Body, Controller, Get, Post, Put, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { testRunCaseStatus } from '../config/enums.js';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { RunCase } from '../models/index.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/runCases.js';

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

const INTERNAL = 'Internal Server Error';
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
    if (!Number.isInteger(status) || (status as number) < 0 || (status as number) >= testRunCaseStatus.length) {
      throw new HttpError(400, { error: 'status must be one of 0-5' });
    }
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.setRunCaseResults(ctx, runId, runCaseIds, status as number)));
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
}
