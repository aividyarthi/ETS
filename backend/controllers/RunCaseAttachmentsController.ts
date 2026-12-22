import type express from 'express';
import { Controller, Delete, Get, Path, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Attachment, RunCase } from '../models/index.js';
import { inWrite } from '../services/context.js';
import { deleteRunCaseAttachment } from '../services/attachments.js';

interface RunCaseAttachmentRow {
  id: number;
  title: string;
  detail: string | null;
  filename: string;
  sha256: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
  runCaseAttachments: { runCaseId: number; attachmentId: number; createdAt: Date; updatedAt: Date };
}

const INTERNAL = 'Internal Server Error';

@Route('runcaseattachments')
@Tags('runcaseattachments')
export class RunCaseAttachmentsController extends Controller {
  // a missing runCaseId is answered by the visible:runCaseId check (400 'runCaseId is required')
  @Get()
  @Security('jwt', ['visible:runCaseId'])
  public async listRunCaseAttachments(@Query() runCaseId: Id): Promise<RunCaseAttachmentRow[]> {
    return guard(INTERNAL, async () => {
      const runCase = await RunCase.findByPk(runCaseId, {
        include: [
          {
            model: Attachment,
            // `as` keeps the legacy join key (the string through-model was named runCaseAttachments)
            through: { as: 'runCaseAttachments', attributes: ['runCaseId', 'attachmentId', 'createdAt', 'updatedAt'] },
          },
        ],
      });
      if (!runCase) throw new HttpError(404, { error: 'RunCase not found' });
      const { Attachments } = runCase as RunCase & { Attachments?: Attachment[] };
      // cast: the include adds the runCaseAttachments key, which the model type does not know
      return (Attachments || []) as unknown as RunCaseAttachmentRow[];
    });
  }

  @Delete('{attachmentId}')
  @Security('jwt', ['reporter:runCaseId'])
  public async deleteRunCaseAttachment(
    @Request() req: express.Request,
    @Path() attachmentId: Id,
    @Query() runCaseId: Id
  ): Promise<void> {
    return guard(INTERNAL, async () => {
      await inWrite(req, (ctx) => deleteRunCaseAttachment(ctx, runCaseId, attachmentId));
    });
  }
}
