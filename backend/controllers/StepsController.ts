import type express from 'express';
import { Body, Controller, Post, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/steps.js';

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
  ): Promise<object[]> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updateSteps(ctx, caseId as Id, body)));
  }
}
