import type express from 'express';
import { Controller, Get, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { User } from '../models/index.js';
import { search, type SearchResult } from '../services/search.js';

const INTERNAL = 'Internal Server Error';
const MAX_LENGTH = 100;

@Route('search')
@Tags('search')
export class SearchController extends Controller {
  /** Projects, cases, plans and runs by name or readable ID, at most 5 of each; shorter than 2 characters finds nothing. */
  @Get()
  @Security('jwt')
  public async searchAll(@Request() req: express.Request, @Query() q: string): Promise<SearchResult> {
    return guard(INTERNAL, () => {
      if (q.length > MAX_LENGTH) throw new HttpError(400, { error: `Search for at most ${MAX_LENGTH} characters` });
      return search(req.user as User, q);
    });
  }
}
