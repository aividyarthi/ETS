import type express from 'express';
import Papa from 'papaparse';
import { Controller, Get, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { auditorProjectIds, isAuditor } from '../auth/access.js';
import { guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { contentDisposition } from '../config/contentDisposition.js';
import type { User } from '../models/index.js';
import { verifyChain } from '../services/auditVerify.js';
import { AUDIT_PAGE_SIZE, NO_CLIENT, findAuditAll, findAuditPage } from '../services/audit.js';
import { FORMULA } from '../services/importFile.js';

/** One auditEvents row; id is a BIGINT, sent as a string. */
export interface AuditEventRow {
  id: string;
  /** ISO 8601 */
  occurredAt: string;
  actorType: string;
  actorId: number | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: number | null;
  projectId: number | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  requestId: string | null;
  /** ip and userAgent are left out for an auditor. */
  ip?: string | null;
  userAgent?: string | null;
  prevHash: string;
  hash: string;
}

const INTERNAL = 'Internal Server Error';

// every table column, in table order, so an empty export still has the header
const COLUMNS: (keyof AuditEventRow)[] = [
  'id',
  'occurredAt',
  'actorType',
  'actorId',
  'actorLabel',
  'action',
  'entityType',
  'entityId',
  'projectId',
  'before',
  'after',
  'requestId',
  'ip',
  'userAgent',
  'prevHash',
  'hash',
];

// The project filter for the caller: an auditor's projects only, so another project's ID matches nothing.
async function projectScope(user: User, projectId?: number): Promise<number | number[] | undefined> {
  if (!isAuditor(user)) return projectId;
  const ids = await auditorProjectIds(user);
  return projectId === undefined ? ids : ids.filter((id) => id === projectId);
}

/**
 * A 1-based page number.
 * @isInt
 * @minimum 1
 */
type Page = number;

// Static paths first: tsoa registers in declaration order.
@Route('audit')
@Tags('audit')
export class AuditController extends Controller {
  /** Recomputes the audit log's hash chain; firstBrokenId is the first event that fails. */
  @Get('verify')
  @Security('jwt', ['auditReader'])
  public async verifyAudit(): Promise<{ ok: boolean; checked: number; firstBrokenId: string | null }> {
    return guard(INTERNAL, () => verifyChain());
  }

  /** Every event the filters match, newest first, as CSV with all columns (an attachment). */
  @Get('export')
  @Security('jwt', ['auditReader'])
  public async exportAudit(
    @Request() req: express.Request,
    @Query() from?: Date,
    @Query() to?: Date,
    @Query() projectId?: Id,
    @Query() actorId?: Id,
    @Query() action?: string
  ): Promise<void> {
    return guard(INTERNAL, async () => {
      const user = req.user as User;
      const filters = { from, to, projectId: await projectScope(user, projectId), actorId, action };
      const events = await findAuditAll(filters);
      const rows = events.map((e) => {
        const row = e.get({ plain: true });
        return {
          ...row,
          occurredAt: row.occurredAt.toISOString(),
          before: row.before && JSON.stringify(row.before),
          after: row.after && JSON.stringify(row.after),
        };
      });
      const columns = isAuditor(user) ? COLUMNS.filter((c) => !NO_CLIENT.exclude.includes(c)) : COLUMNS;
      const res = req.res as express.Response;
      res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      res.setHeader('Content-Disposition', contentDisposition('audit-log.csv'));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.send(Papa.unparse(rows, { quotes: true, columns, escapeFormulae: FORMULA }));
    });
  }

  /** The audit log, newest first, 50 events a page. */
  @Get()
  @Security('jwt', ['auditReader'])
  public async listAudit(
    @Request() req: express.Request,
    @Query() from?: Date,
    @Query() to?: Date,
    @Query() projectId?: Id,
    @Query() actorId?: Id,
    @Query() action?: string,
    @Query() page: Page = 1
  ): Promise<{ events: AuditEventRow[]; total: number; page: number; pageSize: number }> {
    return guard(INTERNAL, async () => {
      const user = req.user as User;
      const filters = { from, to, projectId: await projectScope(user, projectId), actorId, action };
      const { rows, count } = await findAuditPage(filters, page, isAuditor(user) ? NO_CLIENT : undefined);
      return { events: rows as unknown as AuditEventRow[], total: count, page, pageSize: AUDIT_PAGE_SIZE };
    });
  }
}
