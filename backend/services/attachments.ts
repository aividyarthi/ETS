import fs from 'fs';
import path from 'path';
import { uploadDir } from '../config/upload.js';
import { HttpError } from '../http/errors.js';
import { Attachment, CaseAttachment, RunCaseAttachment } from '../models/index.js';
import type { WriteContext } from './context.js';

export type UploadedFile = Pick<Express.Multer.File, 'originalname' | 'filename'>;

const notFound = () => new HttpError(404, 'Attachment not found');

const createAttachments = (ctx: WriteContext, files: UploadedFile[]) =>
  Attachment.bulkCreate(
    files.map((file) => ({ title: file.originalname, filename: file.filename })),
    { transaction: ctx.transaction }
  );

export async function createCaseAttachments(
  ctx: WriteContext,
  caseId: number,
  files: UploadedFile[]
): Promise<Attachment[]> {
  const attachments = await createAttachments(ctx, files);
  await CaseAttachment.bulkCreate(
    attachments.map((attachment) => ({ caseId, attachmentId: attachment.id })),
    { transaction: ctx.transaction }
  );
  return attachments;
}

export async function createRunCaseAttachments(
  ctx: WriteContext,
  runCaseId: number,
  files: UploadedFile[]
): Promise<Attachment[]> {
  const attachments = await createAttachments(ctx, files);
  await RunCaseAttachment.bulkCreate(
    attachments.map((attachment) => ({ runCaseId, attachmentId: attachment.id })),
    { transaction: ctx.transaction }
  );
  return attachments;
}

/** Deletes the attachment row (the database drops its case link); returns the file name to remove after commit. */
export async function deleteCaseAttachment(ctx: WriteContext, attachmentId: number): Promise<string> {
  const { transaction } = ctx;
  const attachment = await Attachment.findByPk(attachmentId, { transaction });
  if (!attachment) throw notFound();
  await attachment.destroy({ transaction });
  return attachment.filename;
}

/** Only an attachment of this run case may go; returns the file name to remove after commit. */
export async function deleteRunCaseAttachment(
  ctx: WriteContext,
  runCaseId: number,
  attachmentId: number
): Promise<string> {
  const { transaction } = ctx;
  const link = await RunCaseAttachment.findOne({ where: { runCaseId, attachmentId }, transaction });
  if (!link) throw notFound();
  const attachment = await Attachment.findByPk(attachmentId, { transaction });
  if (!attachment) throw notFound();
  await link.destroy({ transaction });
  await attachment.destroy({ transaction });
  return attachment.filename;
}

/** Fire and forget: a file that cannot be removed is logged, not an error. */
export function removeUploadedFile(filename: string): void {
  fs.unlink(path.join(uploadDir, filename), (err) => {
    if (err) console.error('Error deleting file:', err);
  });
}
