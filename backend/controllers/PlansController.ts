import type express from 'express';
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
import { guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import type { PlanConditions } from '../models/index.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/plans.js';
import type { CaseTableRow } from './CasesController.js';

interface PlanRow {
  id: number;
  number: number;
  projectId: number;
  title: string;
  description: string | null;
  createdByUserId: number | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface PlanQueryRow {
  id: number;
  planId: number;
  kind: 'list' | 'folders' | 'conditions';
  title: string;
  caseIds: number[];
  folderIds: number[];
  conditions: PlanConditions;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface PlanListRow {
  id: number;
  number: number;
  title: string;
  description: string | null;
  caseCount: number;
  openRunCount: number;
  lastRunAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

type PlanCaseRow = CaseTableRow & { origins: number[] };

interface PlanOverview {
  plan: {
    id: number;
    title: string;
    description: string | null;
    createdByUserId: number | null;
    createdByName: string | null;
    createdAt: Date;
  };
  caseCount: number;
  projectCaseCount: number;
  /** Every live run made from the plan, newest first; counts are run cases by status. */
  runs: {
    id: number;
    name: string;
    state: number | null;
    createdAt: Date;
    updatedAt: Date;
    total: number;
    counts: Record<number, number>;
  }[];
  /** cells[i] is the case's status in runIds[i], or null when the case is not in that run. */
  failureGrid: { runIds: number[]; cases: { caseId: number; number: number; title: string; failCount: number; cells: (number | null)[] }[] };
}

const INTERNAL = 'Internal Server Error';

// Static paths (preview-query) are declared before the {planId} routes: tsoa registers in declaration order.
@Route('plans')
@Tags('plans')
export class PlansController extends Controller {
  /** The project's plans, newest first, each with its live case count. */
  @Get()
  @Security('jwt', ['visible:projectId'])
  public async listPlans(@Query() projectId: Id): Promise<PlanListRow[]> {
    return guard(INTERNAL, () => service.listPlans(projectId));
  }

  @Post()
  @SuccessResponse(201, 'Created')
  @Security('jwt', ['developer:projectId'])
  public async createPlan(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Body() body: service.PlanBody & { queries?: service.QueryInput[] }
  ): Promise<PlanRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.createPlan(ctx, projectId, body)));
  }

  /** The cases an unsaved query matches; nothing is stored. */
  @Post('preview-query')
  @Security('jwt', ['visible:projectId'])
  public async previewQuery(@Query() projectId: Id, @Body() body: service.QueryInput): Promise<{ cases: CaseTableRow[] }> {
    return guard(INTERNAL, async () => ({ cases: (await service.previewQuery(projectId, body)) as unknown as CaseTableRow[] }));
  }

  @Get('{planId}')
  @Security('jwt', ['visible:planId'])
  public async getPlan(@Path() planId: Id): Promise<PlanRow & { queries: PlanQueryRow[] }> {
    return guard(INTERNAL, async () => (await service.getPlan(planId)) as PlanRow & { queries: PlanQueryRow[] });
  }

  @Put('{planId}')
  @Security('jwt', ['developer:planId'])
  public async updatePlan(
    @Request() req: express.Request,
    @Path() planId: Id,
    @Body() body: service.PlanBody
  ): Promise<PlanRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updatePlan(ctx, planId, body)));
  }

  @Delete('{planId}')
  @SuccessResponse(204, 'No Content')
  @Security('jwt', ['developer:planId'])
  public async deletePlan(@Request() req: express.Request, @Path() planId: Id): Promise<void> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.deletePlan(ctx, planId)));
  }

  @Post('{planId}/duplicate')
  @SuccessResponse(201, 'Created')
  @Security('jwt', ['developer:planId'])
  public async duplicatePlan(@Request() req: express.Request, @Path() planId: Id): Promise<PlanRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.duplicatePlan(ctx, planId)));
  }

  /** The plan's cases, worked out now, each with the ids of the queries that brought it in. */
  @Get('{planId}/cases')
  @Security('jwt', ['visible:planId'])
  public async planCases(@Path() planId: Id, @Query() search?: string): Promise<{ cases: PlanCaseRow[] }> {
    return guard(INTERNAL, async () => ({ cases: (await service.planCases(planId, search)) as unknown as PlanCaseRow[] }));
  }

  /** Details, coverage, runs made from the plan and the failure grid over the newest `runs` runs (default 10, max 50). */
  @Get('{planId}/overview')
  @Security('jwt', ['visible:planId'])
  public async planOverview(@Path() planId: Id, @Query() runs?: number): Promise<PlanOverview> {
    return guard(INTERNAL, () => service.planOverview(planId, runs));
  }

  @Post('{planId}/queries')
  @SuccessResponse(201, 'Created')
  @Security('jwt', ['developer:planId'])
  public async addQuery(
    @Request() req: express.Request,
    @Path() planId: Id,
    @Body() body: service.QueryInput
  ): Promise<PlanQueryRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.addQuery(ctx, planId, body)));
  }

  @Put('{planId}/queries/{queryId}')
  @Security('jwt', ['developer:planId'])
  public async updateQuery(
    @Request() req: express.Request,
    @Path() planId: Id,
    @Path() queryId: Id,
    @Body() body: service.QueryInput
  ): Promise<PlanQueryRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updateQuery(ctx, planId, queryId, body)));
  }

  @Delete('{planId}/queries/{queryId}')
  @SuccessResponse(204, 'No Content')
  @Security('jwt', ['developer:planId'])
  public async deleteQuery(@Request() req: express.Request, @Path() planId: Id, @Path() queryId: Id): Promise<void> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.deleteQuery(ctx, planId, queryId)));
  }
}
