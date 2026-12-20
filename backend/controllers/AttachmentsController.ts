import fs from 'fs';
import path from 'path';
import type express from 'express';
import { Controller, Delete, Get, Path, Request, Route, Security, Tags } from '@tsoa/runtime';
import { uploadDir } from '../config/upload.js';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Attachment } from '../models/index.js';
import { inWrite } from '../services/context.js';
import { deleteCaseAttachment, removeUploadedFile } from '../services/attachments.js';

const INTERNAL = 'Internal Server Error';

@Route('attachments')
@Tags('attachments')
export class AttachmentsController extends Controller {
  @Get('download/{attachmentId}')
  @Security('jwt', ['visible:attachmentId'])
  public async downloadAttachment(@Request() req: express.Request, @Path() attachmentId: Id): Promise<void> {
    return guard(INTERNAL, async () => {
      const attachment = await Attachment.findByPk(attachmentId);
      if (!attachment) throw new HttpError(404, 'Attachment not found');
      const filePath = path.join(uploadDir, attachment.filename);
      if (!fs.existsSync(filePath)) throw new HttpError(404, { error: 'File not found' });
      const res = req.res as express.Response;
      // wait for the transfer, so tsoa sees the headers sent and leaves the response alone
      await new Promise<void>((resolve, reject) => res.download(filePath, (err) => (err ? reject(err) : resolve())));
    });
  }

  @Delete('{attachmentId}')
  @Security('jwt', ['developer:attachmentId'])
  public async deleteAttachment(@Request() req: express.Request, @Path() attachmentId: Id): Promise<void> {
    return guard(INTERNAL, async () => {
      removeUploadedFile(await inWrite(req, (ctx) => deleteCaseAttachment(ctx, attachmentId)));
    });
  }
}
