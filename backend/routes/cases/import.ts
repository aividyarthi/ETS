import { createHash } from 'crypto';
import path from 'path';
import express, { type RequestHandler } from 'express';
import multer from 'multer';
import XLSX from 'xlsx';
import { requireAccess, signedIn } from '../../auth/express.js';
import { automationStatus, priorities, templates, testTypes } from '../../config/enums.js';
import { inWrite } from '../../services/context.js';
import { importCases, type ImportedCase } from '../../services/cases.js';
import { sequelize } from '../../db.js';
import { HttpError } from '../../http/errors.js';
import { applyImport, describeColumns, importProjectId, planImport, savedSettings } from '../../services/caseImport.js';
import { readImportFile, type ImportSheet } from '../../services/importFile.js';
import { checkSettings, suggestSettings } from '../../services/importMatch.js';
import { failedRowsCsv, parseRows } from '../../services/importRows.js';

type Row = Record<string, unknown>;

const allowedExtensions = ['.xlsx', '.xls'];
const allowedMimeTypes = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
];

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const extname = allowedExtensions.includes(path.extname(file.originalname).toLowerCase());
    if (extname && allowedMimeTypes.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Only Excel files (.xlsx, .xls) are allowed!'));
  },
  limits: { fileSize: 50 * 1024 * 1024 },
});

// multer's own errors (filter, size limit) answer 400 with their message
const singleFile: RequestHandler = (req, res, next) =>
  upload.single('file')(req, res, (err: unknown) =>
    err ? res.status(400).json({ error: (err as Error).message }) : next()
  );

const required = ['title', 'priority', 'type', 'template'];
const enums: [string, string[]][] = [
  ['priority', priorities],
  ['type', testTypes],
  ['automationStatus', automationStatus],
  ['template', templates],
];

function rowError(row: Row, index: number): string | null {
  const rowNumber = index + 2; // row 1 is the header
  const missing = required.find((field) => !row[field]);
  if (missing) return `Row ${rowNumber} is missing required field: ${missing}`;
  for (const [field, values] of enums) {
    if (row[field] && !values.includes(row[field] as string))
      return `Row ${rowNumber} has invalid ${field}: ${row[field]}`;
  }
  return null;
}

type OldImportCase = Omit<ImportedCase, 'folderId'>;

/** Validate the sheet rows; consecutive rows with the same title are one case's steps. */
export function parseImportRows(rows: Row[]): { error: string } | { cases: OldImportCase[] } {
  for (const [index, row] of rows.entries()) {
    const error = rowError(row, index);
    if (error) return { error };
  }
  const cases: OldImportCase[] = [];
  for (const row of rows) {
    const title = String(row.title).trim();
    const step = { step: (row.step as string) || '', result: (row.expectedStepResult as string) || '' };
    const last = cases[cases.length - 1];
    if (last?.fields.title === title) {
      last.steps.push(step);
      continue;
    }
    const index = (values: string[], field: string, fallback: string) =>
      values.indexOf((row[field] as string) || fallback);
    cases.push({
      fields: {
        title,
        description: (row.description as string) || '',
        state: 0,
        priority: index(priorities, 'priority', 'medium'),
        type: index(testTypes, 'type', 'other'),
        preConditions: (row.preConditions as string | undefined) ?? null,
        expectedResults: (row.expectedResults as string | undefined) ?? null,
        automationStatus: index(automationStatus, 'automationStatus', 'automation-not-required'),
        template: index(templates, 'template', 'text'),
      },
      steps: [step],
    });
  }
  return { cases };
}

const router = express.Router();

// Access is checked before multer reads the upload.
router.post('/import', signedIn(false), requireAccess('developer', 'folderId'), singleFile, async (req, res) => {
  const { folderId } = req.query;
  if (!req.file?.buffer) return res.status(400).json({ error: 'No file uploaded' });
  if (!folderId) return res.status(400).json({ error: 'folderId is required' });

  let rows: Row[];
  try {
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    rows = XLSX.utils.sheet_to_json<Row>(workbook.Sheets[workbook.SheetNames[0]]);
  } catch (error) {
    console.error(error);
    return res.status(400).json({ error: 'Invalid Excel file' });
  }

  const parsed = parseImportRows(rows);
  if ('error' in parsed) return res.status(400).json({ error: parsed.error });

  try {
    const cases = parsed.cases.map((c) => ({ ...c, folderId: Number(folderId) }));
    return res.json(await inWrite(req, (ctx) => importCases(ctx, cases)));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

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
    applyImport(ctx, projectId, folderId, parsed, file, settings, String(req.body?.fingerprint), skip)
  );
  res.json({ ...result, failures: parsed.failures, failedCsv: failedRowsCsv(sheet, parsed.failures) });
});

export default router;
