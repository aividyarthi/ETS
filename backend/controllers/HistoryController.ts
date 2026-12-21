import type express from 'express';
import { Controller, Get, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import type { User } from '../models/index.js';
import { canSeeProject, checkAdmin } from '../auth/access.js';
import { findHistory } from '../services/audit.js';
import type { AuditEventRow } from './AuditController.js';

/** An audit event as record history shows it: the actor's ip and user agent are left out. */
type HistoryEventRow = Omit<AuditEventRow, 'ip' | 'userAgent'>;

type EntityType = 'project' | 'folder' | 'case' | 'tag' | 'run' | 'run_case' | 'member' | 'user' | 'plan';

@Route('history')
@Tags('audit')
export class HistoryController extends Controller {
  /**
   * One record's audit events, newest first (at most 500). The caller must see the project of the newest event;
   * events with no project (users, sign-ins) are admin-only.
   */
  @Get()
  @Security('jwt')
  public async getHistory(
    @Request() req: express.Request,
    @Query() entityType: EntityType,
    @Query() entityId: Id
  ): Promise<HistoryEventRow[]> {
    return guard('Internal Server Error', async () => {
      const events = await findHistory(entityType, entityId);
      if (!events.length) return [];
      const user = req.user as User;
      const { projectId } = events[0];
      if (projectId === null) checkAdmin(user);
      else if (!(await canSeeProject(user, projectId))) throw new HttpError(403, { error: 'Forbidden' });
      return events as unknown as HistoryEventRow[];
    });
  }
}
