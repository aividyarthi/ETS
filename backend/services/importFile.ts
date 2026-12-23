import path from 'path';
import Papa from 'papaparse';
import XLSX from 'xlsx';
import { HttpError } from '../http/errors.js';

export interface ImportSheet {
  name: string;
  /** Unique, so each column can be told apart. */
  headers: string[];
  /** Non-empty rows with their row number in the file; cells line up with the headers. */
  rows: { row: number; cells: string[] }[];
}

/** What a CSV's only sheet is called. */
export const CSV_SHEET = 'CSV';

const MAX_ROWS = 5000;
// one stray cell in the last column would make every row 16,384 cells wide
const MAX_COLUMNS = 200;

/** The two columns in front of a CSV of failed rows. */
export const IMPORT_ROW = 'Import row';
export const IMPORT_ERROR = 'Import error';

/** Excel runs text that starts like this as a formula. For Papa's escapeFormulae: `true` misses text with line breaks. */
export const FORMULA = /^'*[=+\-@\t\r]/;
/** A leading ' stops a formula. `unguarded` takes the ' off again. */
export const guarded = (text: string) => (FORMULA.test(text) ? `'${text}` : text);
const unguarded = (text: string) => text.replace(/^'(?='*[=+\-@\t\r])/, '');

/** The form text is compared and saved in. */
export const cleanText = (text: string) => text.replace(/\r\n?/g, '\n').trim();

const ZIP = '504b0304';
const OLE = 'd0cf11e0';

type RawRow = { row: number; cells: string[] };

const refuse = (error: string) => new HttpError(400, { error });
const isEmpty = (cell: string | undefined) => !cell?.trim();

/** The sheets of an .xlsx, .xls or .csv file that have a header; 400 when it can't be read. */
export function readImportFile(buffer: Buffer, fileName: string): ImportSheet[] {
  const extension = path.extname(fileName).toLowerCase();
  let raw: { name: string; rows: RawRow[] }[];
  if (extension === '.csv') raw = [{ name: CSV_SHEET, rows: csvRows(buffer) }];
  else if (extension === '.xlsx' || extension === '.xls') raw = excelSheets(buffer);
  else throw refuse('Choose an Excel (.xlsx, .xls) or CSV file');
  const sheets = raw.flatMap(({ name, rows }) => toSheet(name, rows) ?? []);
  if (sheets.length === 0) throw refuse('The file is empty');
  return sheets;
}

function toSheet(name: string, all: RawRow[]): ImportSheet | null {
  const [header, ...rows] = all.filter((r) => r.cells.some((c) => !isEmpty(c)));
  if (!header) return null;
  if (rows.length > MAX_ROWS) {
    throw refuse(`Sheet "${name}" has ${rows.length.toLocaleString('en')} rows. The limit is 5,000 rows per sheet.`);
  }
  // only our own CSVs (failed rows, case export) have these: elsewhere a leading ' is the person's own
  if (header.cells.some((c) => [IMPORT_ERROR, 'folderId'].includes(c.trim()))) {
    for (const r of [header, ...rows]) r.cells = r.cells.map(unguarded);
  }
  let width = 0;
  for (const { cells } of [header, ...rows]) {
    for (let i = cells.length; i > width; i--) if (!isEmpty(cells[i - 1])) width = i;
  }
  if (width > MAX_COLUMNS) {
    const last = XLSX.utils.encode_col(width - 1);
    throw refuse(`Sheet "${name}" has text as far as column ${last}. The limit is ${MAX_COLUMNS} columns.`);
  }
  return {
    name,
    headers: uniqueHeaders(Array.from({ length: width }, (_, i) => header.cells[i] ?? '')),
    rows: rows.map(({ row, cells }) => ({ row, cells: Array.from({ length: width }, (_, i) => cells[i] ?? '') })),
  };
}

function uniqueHeaders(raw: string[]): string[] {
  const named = raw.map((h, i) => h.replace(/\s+/g, ' ').trim() || `Column ${XLSX.utils.encode_col(i)}`);
  const taken = new Set(named);
  const used = new Set<string>();
  return named.map((name) => {
    let unique = name;
    for (let n = 2; used.has(unique) || (unique !== name && taken.has(unique)); n++) unique = `${name} (${n})`;
    used.add(unique);
    return unique;
  });
}

function csvRows(buffer: Buffer): RawRow[] {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); // drops a byte-order mark
  } catch {
    throw refuse('This CSV is not UTF-8 text. In Excel, save it as "CSV UTF-8 (Comma delimited)" and try again.');
  }
  const { data, errors } = Papa.parse<string[]>(text, { delimiter: separator(text) });
  const quote = errors.find((e) => e.type === 'Quotes');
  // reading on would swallow the rows after it
  if (quote)
    throw refuse(`The quotes in row ${(quote.row ?? 0) + 1} of this CSV don't match up. Fix that row and try again.`);
  return data.map((cells, i) => ({ row: i + 1, cells: cells.map(withoutNul) }));
}

// Papa's own guess fails on files with two columns or empty rows, so the header row decides.
function separator(text: string): string {
  const header =
    text
      .replace(/"[^"]*"/g, 'x')
      .split(/[\r\n]+/)
      .find((line) => /[^\s,;]/.test(line)) ?? '';
  const count = (s: string) => header.split(s).length;
  return [';', '\t'].reduce((best, s) => (count(s) > count(best) ? s : best), ',');
}

function excelSheets(buffer: Buffer): { name: string; rows: RawRow[] }[] {
  // SheetJS reads any bytes as text, so check for a zip (.xlsx) or an OLE file (.xls, protected .xlsx) first
  const signature = buffer.subarray(0, 4).toString('hex');
  if (signature !== ZIP && signature !== OLE) throw refuse('This is not a valid Excel file');
  const locked = () => refuse('This file has a password. Remove the password in Excel and try again.');
  try {
    // a protected .xlsx is an OLE file around the encrypted workbook
    if (signature === OLE && XLSX.CFB.find(XLSX.CFB.read(buffer, { type: 'buffer' }), '/EncryptedPackage'))
      throw locked();
    const book = XLSX.read(buffer, { type: 'buffer', cellHTML: false, cellFormula: false });
    return book.SheetNames.map((name) => ({ name, rows: sheetRows(book.Sheets[name]) }));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (/password/i.test((error as Error).message)) throw locked(); // a protected .xls
    throw refuse('This Excel file is damaged or not a valid Excel file');
  }
}

// Goes by the cells that exist: a sheet's stated range can be the whole grid.
function sheetRows(sheet: XLSX.WorkSheet): RawRow[] {
  const rows = new Map<number, string[]>();
  for (const [address, cell] of Object.entries(sheet) as [string, XLSX.CellObject][]) {
    if (address.startsWith('!')) continue;
    const text = cellText(cell);
    if (isEmpty(text)) continue;
    const { r, c } = XLSX.utils.decode_cell(address);
    const cells = rows.get(r) ?? [];
    cells[c] = text;
    rows.set(r, cells);
  }
  return [...rows]
    .sort(([a], [b]) => a - b)
    .map(([r, cells]) => ({ row: r + 1, cells: Array.from(cells, (c) => c ?? '') }));
}

function cellText(cell: XLSX.CellObject): string {
  // as Excel shows it, except 9.99E+06, which loses digits of a numeric key
  const shown = cell.t === 's' || (cell.t === 'n' && /\dE[+-]?\d/i.test(cell.w ?? '')) ? cell.v : (cell.w ?? cell.v);
  return withoutNul(String(shown ?? ''));
}

// PostgreSQL can't store a NUL character
export const withoutNul = (text: string) => text.replaceAll('\0', '');
