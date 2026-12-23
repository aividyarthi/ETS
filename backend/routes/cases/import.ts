import { createHash } from 'crypto';
import express, { type RequestHandler } from 'express';
import multer from 'multer';
import { requireAccess, signedIn } from '../../auth/express.js';
import { recordTogether } from '../../services/audit.js';
import { inWrite } from '../../services/context.js';
import { sequelize } from '../../db.js';
import { HttpError } from '../../http/errors.js';
import { applyImport, describeColumns, importProjectId, planImport, savedSettings } from '../../services/caseImport.js';
import { readImportFile, type ImportSheet } from '../../services/importFile.js';
import { checkSettings, suggestSettings } from '../../services/importMatch.js';
import { failedRowsCsv, parseRows } from '../../services/importRows.js';

const router = express.Router();

const MAX_MB = 10;
const importUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024 },
  defParamCharset: 'utf8',
});

const importFile: RequestHandler = (req, res, next) =>
  importUpload.single('file')(req, res, (err: unknown) => {
    if (!err) return next();
    const tooBig = (err as multer.MulterError).code === 'LIMIT_FILE_SIZE';
    res.status(400).json({ error: tooBig ? `The file is larger than ${MAX_MB} MB` : (err as Error).message });
  });

// Access is checked before the upload is read.
const importAccess = [signedIn(false), requireAccess('developer', 'folderId'), importFile];

/** The uploaded file's sheets; 400 when there is no file or it can't be read. */
function uploadedFile(req: express.Request) {
  if (!req.file) throw new HttpError(400, { error: 'No file uploaded' });
  const { buffer, originalname } = req.file;
  return { sheets: readImportFile(buffer, originalname), hash: createHash('sha256').update(buffer).digest('hex') };
}

/** The file read with the settings that came with it. */
function readCases(req: express.Request) {
  const { sheets, hash } = uploadedFile(req);
  const settings = checkSettings(jsonField(req, 'settings'), sheets);
  const sheet = sheets.find((s) => s.name === settings.sheet) as ImportSheet;
  return { sheet, settings, hash, parsed: parseRows(sheet, settings) };
}

/** The first rows of the cases the person unticked. */
function skippedRows(req: express.Request): number[] {
  const skip = jsonField(req, 'skip');
  if (!Array.isArray(skip) || !skip.every((row) => Number.isInteger(row))) {
    throw new HttpError(400, { error: 'skip must be a list of row numbers' });
  }
  return skip;
}

function jsonField(req: express.Request, name: string): unknown {
  try {
    return JSON.parse(req.body?.[name]);
  } catch {
    return undefined;
  }
}

router.post('/import/columns', importAccess, async (req: express.Request, res: express.Response) => {
  const { sheets } = uploadedFile(req);
  const saved = await savedSettings(await importProjectId(Number(req.query.folderId)));
  const settings = suggestSettings(sheets, saved, req.body?.sheet);
  const sheet = sheets.find((s) => s.name === settings.sheet) as ImportSheet;
  res.json({
    sheets: sheets.map((s) => ({ name: s.name, rows: s.rows.length })),
    columns: describeColumns(sheet),
    settings,
  });
});

router.post('/import/preview', importAccess, async (req: express.Request, res: express.Response) => {
  const { sheet, settings, hash, parsed } = readCases(req);
  const folderId = Number(req.query.folderId);
  const projectId = await importProjectId(folderId);
  const { plan } = await sequelize.transaction({ readOnly: true }, (transaction) =>
    planImport(transaction, projectId, folderId, parsed, hash, settings)
  );
  res.json({ ...plan, failedCsv: failedRowsCsv(sheet, plan.failures) });
});

router.post('/import/confirm', importAccess, async (req: express.Request, res: express.Response) => {
  const { sheet, settings, hash, parsed } = readCases(req);
  const skip = skippedRows(req);
  const folderId = Number(req.query.folderId);
  const projectId = await importProjectId(folderId);
  const file = { name: req.file?.originalname ?? '', hash, sheet };
  const result = await inWrite(req, (ctx) =>
    recordTogether(ctx, (held) =>
      applyImport(held, projectId, folderId, parsed, file, settings, String(req.body?.fingerprint), skip)
    )
  );
  res.json({ ...result, failures: parsed.failures, failedCsv: failedRowsCsv(sheet, parsed.failures) });
});

export default router;
