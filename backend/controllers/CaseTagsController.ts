import type express from 'express';
import { Body, Controller, Post, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/tags.js';

interface CaseTagsBody {
  tagIds?: Id[] | null;
}

const INTERNAL = { error: 'Internal server error' };

@Route('casetags')
@Tags('casetags')
export class CaseTagsController extends Controller {
  @Post('update')
  @Security('jwt', ['developer:caseId'])
  public async updateCaseTags(
    @Request() req: express.Request,
    @Body() body: CaseTagsBody,
    @Query() caseId?: Id
  ): Promise<{ message: string }> {
    return guard(INTERNAL, async () => {
      const { tagIds } = body;
      if (caseId === undefined || !Array.isArray(tagIds)) {
        throw new HttpError(400, { error: 'caseId and tagIds[] are required' });
      }
      if (tagIds.length > 5) throw new HttpError(400, { error: 'Maximum of 5 tags allowed' });
      await inWrite(req, (ctx) => service.updateCaseTags(ctx, caseId, tagIds));
      return { message: 'Tags updated successfully' };
    });
  }
}
