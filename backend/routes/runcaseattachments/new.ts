import express from 'express';
import { requireAccess, signedIn } from '../../auth/express.js';
import { uploadFiles } from '../../config/upload.js';
import { createRunCaseAttachments } from '../../services/attachments.js';
import { saveUploads } from '../attachments/new.js';

const router = express.Router();

// permission is checked before multer writes anything to disk
router.post(
  '/',
  signedIn(false),
  requireAccess('reporter', 'runCaseId'),
  uploadFiles,
  saveUploads('runCaseId', createRunCaseAttachments)
);

export default router;
