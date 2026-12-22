import express, { type Request, type Response } from 'express';
import { requireAccess, signedIn } from '../../auth/express.js';
import { uploadFiles } from '../../config/upload.js';
import { HttpError, isRunLocked, runLocked, sendHttpError } from '../../http/errors.js';
import type { Attachment } from '../../models/index.js';
import { inWrite, type WriteContext } from '../../services/context.js';
import { createCaseAttachments, hashFile, removeUploadedFile, type UploadedFile } from '../../services/attachments.js';

type Create = (ctx: WriteContext, id: number, files: UploadedFile[]) => Promise<Attachment[]>;

/** Records req.files under the query ID; on failure removes the files multer already wrote. */
export const saveUploads = (idName: 'caseId' | 'runCaseId', create: Create) => async (req: Request, res: Response) => {
  const files = req.files as Express.Multer.File[] | undefined;
  if (!files || files.length === 0) return res.status(400).json({ error: 'No files uploaded' });
  try {
    // hashed before the transaction, so no lock is held meanwhile
    const hashed: UploadedFile[] = [];
    for (const { originalname, filename } of files) {
      const hash = await hashFile(filename);
      if (!hash) throw new Error(`Uploaded file is missing: ${filename}`);
      hashed.push({ originalname, filename, sha256: hash.sha256 });
    }
    // the access check already refused a missing, repeated or non-numeric ID
    return res.json(await inWrite(req, (ctx) => create(ctx, Number(req.query[idName]), hashed)));
  } catch (error) {
    files.forEach((file) => removeUploadedFile(file.filename));
    // e.g. a 404 for a deleted case
    if (error instanceof HttpError) return sendHttpError(res, error);
    console.error(error);
    if (isRunLocked(error)) return sendHttpError(res, runLocked());
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const router = express.Router();

// permission is checked before multer writes anything to disk
router.post(
  '/',
  signedIn(false),
  requireAccess('developer', 'caseId'),
  uploadFiles,
  saveUploads('caseId', createCaseAttachments)
);

export default router;
