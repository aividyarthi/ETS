import Papa from 'papaparse';
import { cleanText, guarded, IMPORT_ERROR, IMPORT_ROW, type ImportSheet } from './importFile.js';
import { CHOICES, type ChoiceField, type ImportField, type ImportSettings } from './importMatch.js';

/** One case of the file. A field, `folder` or `steps` is there only when a column is matched to it. */
export interface ParsedCase {
  row: number;
  rows: number[];
  key: string | null;
  /** Below the import folder; empty means the import folder itself. */
  folder?: string[];
  fields: { title: string } & Partial<Record<'description' | 'preConditions' | 'expectedResults', string>> &
    Partial<Record<ChoiceField, number>>;
  steps?: { step: string; result: string }[];
}

export interface Failure {
  rows: number[];
  error: string;
}

const MAX_NAME = 255; // varchar(255)
const MAX_KEY = 100;
const MAX_FOLDER_LEVELS = 20;

/** What an empty cell, or no column at all, gives a new case. */
export const DEFAULT_CHOICES: Record<ChoiceField, number> = {
  priority: CHOICES.priority.indexOf('medium'),
  type: CHOICES.type.indexOf('other'),
  automationStatus: CHOICES.automationStatus.indexOf('automation-not-required'),
};

// "1." "1)" "(1)" "[1]" or "*"; not "1.5 ml" and not "**bold**"
const STEP_MARK = /^\s*(?:\d{1,3}\.(?!\d)|\d{1,3}\)|\(\d{1,3}\)|\[\d{1,3}\]|\*(?!\*))\s*/;

function splitSteps(text: string, split: ImportSettings['stepSplit']): string[] {
  if (split === 'none') return text ? [text] : [];
  const steps: string[] = [];
  for (const line of text.split('\n')) {
    const mark = split === 'numbered' ? STEP_MARK.exec(line) : null;
    if (mark || split === 'lines' || steps.length === 0) steps.push(line.slice(mark?.[0].length ?? 0));
    else steps[steps.length - 1] += `\n${line}`;
  }
  return steps.map((s) => s.trim()).filter(Boolean);
}

// a wrong column matched to Key can put one "key" on thousands of rows
const MAX_LISTED = 5;
const rowList = (rows: number[]) =>
  `${rows.length > 1 ? 'rows' : 'row'} ${rows.slice(0, MAX_LISTED).join(', ')}` +
  (rows.length > MAX_LISTED ? ` and ${rows.length - MAX_LISTED} more` : '');

type Row = { row: number; cells: string[] };

/** Turns the sheet's rows into cases; a case with anything wrong is a failure with all its rows. */
export function parseRows(sheet: ImportSheet, settings: ImportSettings) {
  const columns = settings.columns.map((c, index) => ({ ...c, index }));
  const indexOf = (field: ImportField) => columns.find((c) => c.field === field)?.index ?? -1;
  const at = { key: indexOf('key'), title: indexOf('title'), folder: indexOf('folder') };
  const cell = (row: Row, index: number) => (index < 0 ? '' : row.cells[index]);

  const groups: Row[][] = [];
  for (const { row, cells } of sheet.rows) {
    const next = { row, cells: cells.map(cleanText) };
    const first = groups.at(-1)?.[0];
    const same = (index: number) => first !== undefined && cell(first, index) === cell(next, index);
    const joins = same(at.key) && (cell(next, at.key) !== '' || (same(at.title) && same(at.folder)));
    // rows with nothing to tell them by are not one case
    if (joins && (cell(next, at.key) || cell(next, at.title))) groups[groups.length - 1].push(next);
    else groups.push([next]);
  }

  const rowsByKey = new Map<string, number[]>();
  for (const [first] of groups) {
    const key = cell(first, at.key);
    if (!key) continue;
    const found = rowsByKey.get(key);
    if (found) found.push(first.row);
    else rowsByKey.set(key, [first.row]);
  }

  const cases: ParsedCase[] = [];
  const failures: Failure[] = [];
  for (const rows of groups) {
    const parsed = toCase(rows);
    const errors = [...problems(parsed), ...conflicts(rows)];
    const others = parsed.key ? (rowsByKey.get(parsed.key) ?? []).filter((r) => r !== parsed.row) : [];
    if (others.length > 0) errors.push(`Key ${parsed.key} is also on ${rowList(others)}`);
    if (errors.length > 0) failures.push({ rows: parsed.rows, error: errors.join('. ') });
    else cases.push(parsed);
  }
  return { cases, failures };

  function toCase(rows: Row[]): ParsedCase {
    // a case's text may be on its first row only, or on each of its rows
    const text = (index: number) => rows.map((r) => r.cells[index]).find(Boolean) ?? '';
    const fields: ParsedCase['fields'] = { title: cell(rows[0], at.title) };
    const parsed: ParsedCase = {
      row: rows[0].row,
      rows: rows.map((r) => r.row),
      key: cell(rows[0], at.key) || null,
      fields,
    };
    const description: string[] = [];
    for (const { header, field, index } of columns) {
      const value = text(index);
      if (field === 'description') {
        const label = header.toLowerCase() === 'description' ? '' : `${header.split('(')[0].trim() || header}: `;
        if (value) description.push(label + value);
        fields.description = description.join('\n');
      } else if (field === 'preConditions' || field === 'expectedResults') {
        fields[field] = value;
      } else if (field === 'priority' || field === 'type' || field === 'automationStatus') {
        fields[field] = value ? settings.values[field][value] : DEFAULT_CHOICES[field];
      } else if (field === 'folder') {
        const parts = settings.folderSplit === null ? [value] : value.split(settings.folderSplit);
        parsed.folder = parts.map((p) => p.trim()).filter(Boolean);
      } else if (field === 'steps') {
        parsed.steps = rows.flatMap((r) => rowSteps(r.cells[index], cell(r, indexOf('stepResult'))));
      }
    }
    return parsed;
  }

  function rowSteps(text: string, result: string) {
    const steps = splitSteps(text, settings.stepSplit).map((step) => ({ step, result: '' }));
    if (result && steps.length === 0) return [{ step: '', result }];
    if (result) steps[steps.length - 1].result = result;
    return steps;
  }

  // Rows that follow each other with one key or title may still be two cases: say so instead of dropping one's text.
  function conflicts(rows: Row[]): string[] {
    const caseColumns = columns.filter((c) => !['skip', 'key', 'steps', 'stepResult'].includes(c.field));
    const seen = new Map<number, string>();
    for (const row of rows) {
      for (const { index, header } of caseColumns) {
        const value = row.cells[index];
        if (!value) continue;
        if ((seen.get(index) ?? value) !== value) {
          const by = cell(row, at.key) ? 'key' : 'title';
          return [`Row ${row.row} has the same ${by} as row ${rows[0].row} but a different ${header}`];
        }
        seen.set(index, value);
      }
    }
    return [];
  }
}

/** What is wrong with a case's names; also for the cases an assistant writes. */
export function problems({ key, folder, fields }: Pick<ParsedCase, 'key' | 'folder' | 'fields'>): string[] {
  const found: string[] = [];
  if (!fields.title) found.push('Title is empty');
  if (fields.title.length > MAX_NAME) found.push(`Title is longer than ${MAX_NAME} characters`);
  if (key && key.length > MAX_KEY) found.push(`Key is longer than ${MAX_KEY} characters`);
  if (folder?.some((name) => name.length > MAX_NAME)) {
    found.push(`A folder name is longer than ${MAX_NAME} characters`);
  }
  if (folder && folder.length > MAX_FOLDER_LEVELS) found.push(`Folder has more than ${MAX_FOLDER_LEVELS} levels`);
  return found;
}

/** The failed rows as they are in the file, with their row number and the reason in front; null when none failed. */
export function failedRowsCsv(sheet: ImportSheet, failures: Failure[]): string | null {
  if (failures.length === 0) return null;
  const errors = new Map(failures.flatMap((f) => f.rows.map((row) => [row, f.error] as const)));
  // a file that is itself such a CSV already has the two columns
  const kept = sheet.headers.flatMap((h, i) => (h === IMPORT_ROW || h === IMPORT_ERROR ? [] : [i]));
  const fields = [IMPORT_ROW, IMPORT_ERROR, ...kept.map((i) => guarded(sheet.headers[i]))];
  const data = sheet.rows
    .filter((r) => errors.has(r.row))
    .map((r) => [r.row, guarded(errors.get(r.row) ?? ''), ...kept.map((i) => guarded(r.cells[i]))]);
  // the byte-order mark makes Excel read accents correctly
  return `\uFEFF${Papa.unparse({ fields, data }, { quotes: true })}`;
}
