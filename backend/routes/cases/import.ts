import path from 'path';
import express, { type RequestHandler } from 'express';
import multer from 'multer';
import XLSX from 'xlsx';
import { requireAccess, signedIn } from '../../auth/express.js';
import { automationStatus, priorities, templates, testTypes } from '../../config/enums.js';
import { inWrite } from '../../services/context.js';
import { importCases, type ImportedCase } from '../../services/cases.js';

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

/** Validate the sheet rows; consecutive rows with the same title are one case's steps. */
export function parseImportRows(rows: Row[]): { error: string } | { cases: ImportedCase[] } {
  for (const [index, row] of rows.entries()) {
    const error = rowError(row, index);
    if (error) return { error };
  }
  const cases: ImportedCase[] = [];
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
    return res.json(await inWrite(req, (ctx) => importCases(ctx, Number(folderId), parsed.cases)));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
