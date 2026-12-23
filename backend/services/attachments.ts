import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { uploadDir } from '../config/upload.js';
import { HttpError } from '../http/errors.js';
import { Attachment, CaseAttachment, RunCaseAttachment } from '../models/index.js';
import { record } from './audit.js';
import { folderProjectId, liveCase } from './cases.js';
import { assertNotArchived } from './projects.js';
import { runCaseProjectId } from './runCases.js';
import { assertRunCaseOpen } from './runs.js';
import type { WriteContext } from './context.js';

export type UploadedFile = Pick<Express.Multer.File, 'originalname' | 'filename'> & { sha256: string };

const notFound = () => new HttpError(404, 'Attachment not found');

// Attachment events are recorded on the owning case or run case; the payload names the file, never its bytes.
const fileInfo = (a: Attachment) => ({ attachmentId: a.id, title: a.title, filename: a.filename, sha256: a.sha256 });

const createAttachments = (ctx: WriteContext, files: UploadedFile[]) =>
  Attachment.bulkCreate(
    files.map((file) => ({ title: file.originalname, filename: file.filename, sha256: file.sha256 })),
    { transaction: ctx.transaction }
  );

export async function createCaseAttachments(
  ctx: WriteContext,
  caseId: number,
  files: UploadedFile[]
): Promise<Attachment[]> {
  const testcase = await liveCase(ctx, caseId);
  const projectId = await folderProjectId(ctx, testcase.folderId);
  await assertNotArchived(ctx, projectId);
  const attachments = await createAttachments(ctx, files);
  await CaseAttachment.bulkCreate(
    attachments.map((attachment) => ({ caseId, attachmentId: attachment.id })),
    { transaction: ctx.transaction }
  );
  for (const a of attachments) {
    await record(ctx, { action: 'attachment.add', entityType: 'case', entityId: caseId, projectId, after: fileInfo(a) });
  }
  return attachments;
}

export async function createRunCaseAttachments(
  ctx: WriteContext,
  runCaseId: number,
  files: UploadedFile[]
): Promise<Attachment[]> {
  const projectId = await runCaseProjectId(ctx, runCaseId);
  await assertNotArchived(ctx, projectId);
  await assertRunCaseOpen(ctx, runCaseId);
  const attachments = await createAttachments(ctx, files);
  await RunCaseAttachment.bulkCreate(
    attachments.map((attachment) => ({ runCaseId, attachmentId: attachment.id })),
    { transaction: ctx.transaction }
  );
  for (const a of attachments) {
    await record(ctx, { action: 'attachment.add', entityType: 'run_case', entityId: runCaseId, projectId, after: fileInfo(a) });
  }
  return attachments;
}

/** Marks the attachment deleted; its link row and file stay, so the evidence survives. */
export async function deleteCaseAttachment(ctx: WriteContext, attachmentId: number): Promise<void> {
  const { transaction } = ctx;
  const attachment = await Attachment.findByPk(attachmentId, { transaction });
  if (!attachment) throw notFound();
  // a deleted case's attachments are evidence too: its writes answer 404
  const link = await CaseAttachment.findOne({ where: { attachmentId }, transaction });
  const testcase = link && (await liveCase(ctx, link.caseId));
  await attachment.destroy({ transaction });
  const projectId = testcase ? await folderProjectId(ctx, testcase.folderId) : null;
  const entry = { action: 'attachment.delete', entityType: 'case', entityId: link?.caseId ?? null, projectId };
  await record(ctx, { ...entry, before: fileInfo(attachment) });
}

/** Only an attachment of this run case may go; it is marked deleted, its link row and file stay. */
export async function deleteRunCaseAttachment(
  ctx: WriteContext,
  runCaseId: number,
  attachmentId: number
): Promise<void> {
  await assertRunCaseOpen(ctx, runCaseId);
  const { transaction } = ctx;
  const link = await RunCaseAttachment.findOne({ where: { runCaseId, attachmentId }, transaction });
  if (!link) throw notFound();
  const attachment = await Attachment.findByPk(attachmentId, { transaction });
  if (!attachment) throw notFound();
  await attachment.destroy({ transaction });
  const projectId = await runCaseProjectId(ctx, runCaseId);
  await record(ctx, { action: 'attachment.delete', entityType: 'run_case', entityId: runCaseId, projectId, before: fileInfo(attachment) });
}

/** Streams an uploaded file through sha256; null when it isn't on disk. */
export async function hashFile(filename: string): Promise<{ sha256: string; size: number } | null> {
  const hash = createHash('sha256');
  let size = 0;
  try {
    for await (const chunk of fs.createReadStream(path.join(uploadDir, filename))) {
      hash.update(chunk);
      size += chunk.length;
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
  return { sha256: hash.digest('hex'), size };
}

/** Fire and forget: a file that cannot be removed is logged, not an error. Only for failed uploads now. */
export function removeUploadedFile(filename: string): void {
  fs.unlink(path.join(uploadDir, filename), (err) => {
    if (err) console.error('Error deleting file:', err);
  });
}
