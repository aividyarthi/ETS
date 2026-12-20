import type express from 'express';
import { Body, Controller, Post, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/steps.js';

/** A created step row, or a changed/kept step echoed back as sent. */
interface StepResult {
  id: number;
  step: string;
  result: string;
  createdAt?: Date;
  updatedAt?: Date;
  editState?: 'new' | 'changed' | 'deleted' | 'notChanged';
  caseSteps?: { stepNo: number };
}

const INTERNAL = 'Internal Server Error';

@Route('steps')
@Tags('steps')
export class StepsController extends Controller {
  @Post('update')
  @Security('jwt', ['developer:caseId'])
  public async updateSteps(
    @Request() req: express.Request,
    @Body() body: service.StepChange[],
    @Query() caseId?: Id
  ): Promise<StepResult[]> {
    return guard(
      INTERNAL,
      () => inWrite(req, (ctx) => service.updateSteps(ctx, caseId as Id, body)) as Promise<StepResult[]>
    );
  }
}
