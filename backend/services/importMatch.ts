import { automationStatus, priorities, testTypes } from '../config/enums.js';
import { HttpError } from '../http/errors.js';
import { cleanText, CSV_SHEET, type ImportSheet } from './importFile.js';

/** What a column can become, with its name on screen. */
const FIELDS = {
  key: 'Key',
  title: 'Title',
  folder: 'Folder',
  description: 'Description',
  preConditions: 'Preconditions',
  steps: 'Steps',
  stepResult: 'Step expected result',
  expectedResults: 'Expected result',
  priority: 'Priority',
  type: 'Type',
  automationStatus: 'Automation status',
  skip: 'Skip',
} as const;
export type ImportField = keyof typeof FIELDS;

/** The fields whose values are matched one by one, with the lists they come from. */
export const CHOICES = { priority: priorities, type: testTypes, automationStatus } as const;
export type ChoiceField = keyof typeof CHOICES;
const CHOICE_FIELDS = Object.keys(CHOICES) as ChoiceField[];

const FOLDER_SPLITS = [' > ', ' - ', '/', null] as const;
const STEP_SPLITS = ['numbered', 'lines', 'none'] as const;

export interface ImportSettings {
  sheet: string;
  /** Every column of the sheet, in order. */
  columns: { header: string; field: ImportField }[];
  /** Cell text to enum index, for each different value in the column. */
  values: Record<ChoiceField, Record<string, number>>;
  folderSplit: (typeof FOLDER_SPLITS)[number];
  stepSplit: (typeof STEP_SPLITS)[number];
}

/** What a project remembers. A split is there only once a file had something to split. */
export type SavedSettings = Omit<ImportSettings, 'folderSplit' | 'stepSplit'> &
  Partial<Pick<ImportSettings, 'folderSplit' | 'stepSplit'>>;

const HEADER_ALIASES: Record<string, ImportField> = {
  key: 'key',
  tcid: 'key',
  testcaseid: 'key',
  title: 'title',
  folder: 'folder',
  module: 'folder',
  description: 'description',
  testdata: 'description',
  traceability: 'description',
  precondition: 'preConditions',
  preconditions: 'preConditions',
  step: 'steps',
  steps: 'steps',
  teststeps: 'steps',
  expectedstepresult: 'stepResult',
  expectedresult: 'expectedResults',
  expectedresults: 'expectedResults',
  priority: 'priority',
  type: 'type',
  automationstatus: 'automationStatus',
};

const plain = (text: string) => text.toLowerCase().replace(/[\s_-]/g, '');
const withoutBrackets = (text: string) => text.replace(/\([^)]*\)/g, '');
const own = <T>(map: Record<string, T> | undefined, key: string): T | undefined =>
  map && Object.hasOwn(map, key) ? map[key] : undefined;

const VALUE_ALIASES: Record<ChoiceField, Record<string, number>> = {
  priority: { ...byName(priorities), p0: 0, p1: 1, p2: 2, p3: 3 },
  type: {
    ...byName(testTypes),
    perf: testTypes.indexOf('performance'),
    e2e: testTypes.indexOf('endToEnd'),
    'smoke&sanity': testTypes.indexOf('smokeSanity'),
  },
  automationStatus: byName(automationStatus),
};

function byName(labels: string[]): Record<string, number> {
  return Object.fromEntries(labels.map((label, i) => [plain(label), i]));
}

const refuse = (error: string) => new HttpError(400, { error });

/** The different non-empty values of a column, in file order. */
export function columnValues(sheet: ImportSheet, index: number): string[] {
  return [...new Set(sheet.rows.map((r) => cleanText(r.cells[index])).filter(Boolean))];
}

// our own export names only the last folder of the path, next to the folder's id
const isOwnExport = (headers: string[]) => headers.some((h) => plain(h) === 'folderid');

function matchColumns(sheet: ImportSheet, saved: SavedSettings | null): ImportSettings['columns'] {
  const remembered = new Map(saved?.columns.map((c) => [plain(c.header), c.field]));
  const ownExport = isOwnExport(sheet.headers);
  const used = new Set<ImportField>();
  return sheet.headers.map((header) => {
    let field =
      remembered.get(plain(header)) ??
      own(HEADER_ALIASES, plain(header)) ??
      own(HEADER_ALIASES, plain(withoutBrackets(header))) ??
      'skip';
    // matching it would make Login > Login
    if (ownExport && field === 'folder') field = 'skip';
    if (field !== 'description' && used.has(field)) field = 'skip';
    used.add(field);
    return { header, field };
  });
}

function pickSheet(sheets: ImportSheet[], saved: SavedSettings | null, name?: string): ImportSheet {
  if (name !== undefined) {
    const chosen = sheets.find((s) => s.name === name);
    if (!chosen) throw refuse(`The file has no sheet "${name}"`);
    return chosen;
  }
  const recognised = (s: ImportSheet) => matchColumns(s, saved).filter((c) => c.field !== 'skip').length;
  return (
    sheets.find((s) => s.name === saved?.sheet) ??
    sheets.reduce((best, s) => (recognised(s) > recognised(best) ? s : best))
  );
}

function matchFolderSplit(values: string[], saved: SavedSettings | null): ImportSettings['folderSplit'] {
  const has = (split: string) => values.some((v) => v.includes(split));
  const chosen = saved?.folderSplit;
  if (chosen === null || (chosen && has(chosen))) return chosen;
  // "/" is never guessed: it also turns up inside names
  return has(' > ') ? ' > ' : has(' - ') ? ' - ' : null;
}

/** The settings the matching screen starts with: what the project used before, then guesses. */
export function suggestSettings(
  sheets: ImportSheet[],
  saved: SavedSettings | null,
  sheetName?: string
): ImportSettings {
  const sheet = pickSheet(sheets, saved, sheetName);
  const columns = matchColumns(sheet, saved);
  const valuesOf = (field: ImportField) => {
    const index = columns.findIndex((c) => c.field === field);
    return index < 0 ? [] : columnValues(sheet, index);
  };
  const choices = CHOICE_FIELDS.map((field) => {
    const known = valuesOf(field).flatMap((text) => {
      const value =
        own(saved?.values[field], text) ??
        own(VALUE_ALIASES[field], plain(text)) ??
        own(VALUE_ALIASES[field], plain(withoutBrackets(text)));
      return value === undefined ? [] : [[text, value] as const];
    });
    return [field, Object.fromEntries(known)] as const;
  });
  return {
    sheet: sheet.name,
    columns,
    values: Object.fromEntries(choices) as ImportSettings['values'],
    folderSplit: matchFolderSplit(valuesOf('folder'), saved),
    // with a result per step, each row is one step already
    stepSplit: columns.some((c) => c.field === 'stepResult') ? 'none' : (saved?.stepSplit ?? 'numbered'),
  };
}

/** What to save after an import: this file's matching on top of what earlier files left. */
export function rememberSettings(saved: SavedSettings | null, used: ImportSettings, sheet: ImportSheet): SavedSettings {
  const ownExport = isOwnExport(used.columns.map((c) => c.header));
  // that Skip is about our export, not about the header "folder" in other files
  const learned = used.columns.filter((c) => !(ownExport && plain(c.header) === 'folder'));
  const headers = new Set(learned.map((c) => plain(c.header)));
  const folders = used.columns.findIndex((c) => c.field === 'folder');
  const splittable =
    used.folderSplit !== null || (folders >= 0 && columnValues(sheet, folders).some((v) => / > | - /.test(v)));
  const matched = (field: ImportField) => used.columns.some((c) => c.field === field);
  const cellsOfSteps = matched('steps') && !matched('stepResult');
  return {
    sheet: saved && used.sheet === CSV_SHEET ? saved.sheet : used.sheet,
    columns: [...(saved?.columns ?? []).filter((c) => !headers.has(plain(c.header))), ...learned],
    values: Object.fromEntries(
      CHOICE_FIELDS.map((f) => [f, { ...saved?.values[f], ...used.values[f] }])
    ) as ImportSettings['values'],
    folderSplit: splittable ? used.folderSplit : saved?.folderSplit,
    stepSplit: cellsOfSteps ? used.stepSplit : saved?.stepSplit,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The settings a client sent, checked against the file; keeps only what is known. */
export function checkSettings(input: unknown, sheets: ImportSheet[]): ImportSettings {
  if (!isRecord(input)) throw refuse('The import settings are missing or not valid');
  const sheet = sheets.find((s) => s.name === input.sheet);
  if (!sheet) throw refuse(`The file has no sheet "${String(input.sheet)}"`);

  const sent = Array.isArray(input.columns) ? (input.columns as unknown[]) : [];
  if (sent.length !== sheet.headers.length) throw refuse("The columns don't match the file");
  const columns = sheet.headers.map((header, i) => {
    const column = sent[i];
    if (!isRecord(column) || column.header !== header) throw refuse("The columns don't match the file");
    if (typeof column.field !== 'string' || !Object.hasOwn(FIELDS, column.field)) {
      throw refuse(`Column "${header}" goes to an unknown field`);
    }
    return { header, field: column.field as ImportField };
  });
  const matched = (field: ImportField) => columns.filter((c) => c.field === field).length;
  for (const field of Object.keys(FIELDS) as ImportField[]) {
    if (field !== 'description' && field !== 'skip' && matched(field) > 1) {
      throw refuse(`Only one column can go to ${FIELDS[field]}`);
    }
  }
  if (!matched('title')) throw refuse('Choose the column that goes to Title');
  if (matched('stepResult') && !matched('steps'))
    throw refuse('Step expected result needs a column that goes to Steps');

  const { folderSplit, stepSplit } = input as Partial<ImportSettings>;
  if (!FOLDER_SPLITS.includes(folderSplit as never)) throw refuse('Unknown way to split folder names');
  if (!STEP_SPLITS.includes(stepSplit as never)) throw refuse('Unknown way to split steps');

  const sentValues = isRecord(input.values) ? input.values : {};
  const choices = CHOICE_FIELDS.map((field) => {
    const index = columns.findIndex((c) => c.field === field);
    const map = isRecord(sentValues[field]) ? (sentValues[field] as Record<string, unknown>) : {};
    const chosen = (index < 0 ? [] : columnValues(sheet, index)).map((text) => {
      const value = own(map, text);
      if (!Number.isInteger(value) || (value as number) < 0 || (value as number) >= CHOICES[field].length) {
        throw refuse(`Choose what "${text}" becomes in ${FIELDS[field]}`);
      }
      return [text, value as number] as const;
    });
    return [field, Object.fromEntries(chosen)] as const;
  });
  return {
    sheet: sheet.name,
    columns,
    values: Object.fromEntries(choices) as ImportSettings['values'],
    folderSplit: folderSplit as ImportSettings['folderSplit'],
    stepSplit: stepSplit as ImportSettings['stepSplit'],
  };
}
