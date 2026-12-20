import fs from 'fs';
import path from 'path';
import { uploadDir } from '../config/upload.js';
import { HttpError } from '../http/errors.js';
import { Attachment, CaseAttachment, RunCaseAttachment } from '../models/index.js';
import { liveCase } from './cases.js';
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
  await liveCase(ctx, caseId);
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

/** Marks the attachment deleted; its link row and file stay, so the evidence survives. */
export async function deleteCaseAttachment(ctx: WriteContext, attachmentId: number): Promise<void> {
  const { transaction } = ctx;
  const attachment = await Attachment.findByPk(attachmentId, { transaction });
  if (!attachment) throw notFound();
  // a deleted case's attachments are evidence too: its writes answer 404
  const link = await CaseAttachment.findOne({ where: { attachmentId }, transaction });
  if (link) await liveCase(ctx, link.caseId);
  await attachment.destroy({ transaction });
}

/** Only an attachment of this run case may go; it is marked deleted, its link row and file stay. */
export async function deleteRunCaseAttachment(
  ctx: WriteContext,
  runCaseId: number,
  attachmentId: number
): Promise<void> {
  const { transaction } = ctx;
  const link = await RunCaseAttachment.findOne({ where: { runCaseId, attachmentId }, transaction });
  if (!link) throw notFound();
  const attachment = await Attachment.findByPk(attachmentId, { transaction });
  if (!attachment) throw notFound();
  await attachment.destroy({ transaction });
}

/** Fire and forget: a file that cannot be removed is logged, not an error. Only for failed uploads now. */
export function removeUploadedFile(filename: string): void {
  fs.unlink(path.join(uploadDir, filename), (err) => {
    if (err) console.error('Error deleting file:', err);
  });
}
