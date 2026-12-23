import type en from '@/messages/en.json';

type ImportMessages = (typeof en)['Cases']['import_dialog'];
/** What a column can become. */
type ImportField = keyof ImportMessages['fields'];
/** The fields whose values are matched one by one. */
type ChoiceField = 'priority' | 'type' | 'automationStatus';

/** Mirrors ImportSettings in backend/services/importMatch.ts. */
type ImportSettings = {
  sheet: string;
  columns: { header: string; field: ImportField }[];
  /** Cell text to enum index. */
  values: Record<ChoiceField, Record<string, number>>;
  folderSplit: ' > ' | ' - ' | '/' | null;
  stepSplit: 'numbered' | 'lines' | 'none';
};

type ImportColumns = {
  sheets: { name: string; rows: number }[];
  /** `values` holds the first 50 different ones, `valueCount` how many there are. */
  columns: { header: string; examples: string[]; values: string[]; valueCount: number }[];
  settings: ImportSettings;
};

/** What the import would do to one case; `row` names it. */
type PlanItem = {
  row: number;
  kind: 'create' | 'update';
  key: string | null;
  title: string;
  changes: Record<string, { from: unknown; to: unknown }>;
  editedHere: boolean;
  sameTitle: boolean;
  ticked: boolean;
};

type FailedRows = {
  failures: { rows: number[]; error: string }[];
  failedCsv: string | null;
};

type ImportPreview = FailedRows & {
  items: PlanItem[];
  unchanged: number;
  newFolders: { path: string[]; rows: number[] }[];
  fingerprint: string;
};

type ImportResult = FailedRows & { created: number; updated: number; unchanged: number; leftOut: number };

export type {
  ChoiceField,
  FailedRows,
  ImportColumns,
  ImportField,
  ImportMessages,
  ImportPreview,
  ImportResult,
  ImportSettings,
  PlanItem,
};
