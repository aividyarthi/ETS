import { Controller, Get, Route, Security, Tags } from '@tsoa/runtime';
import { guard } from '../http/errors.js';
import { verifyChain } from '../services/auditVerify.js';

@Route('audit')
@Tags('audit')
export class AuditController extends Controller {
  /** Recomputes the audit log's hash chain; firstBrokenId is the first event that fails. */
  @Get('verify')
  @Security('jwt', ['admin'])
  public async verifyAudit(): Promise<{ ok: boolean; checked: number; firstBrokenId: string | null }> {
    return guard('Internal Server Error', () => verifyChain());
  }
}
