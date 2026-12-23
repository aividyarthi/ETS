import Config from '@/config/config';
import type {
  ChoiceField,
  ImportColumns,
  ImportField,
  ImportMessages,
  ImportPreview,
  ImportResult,
  ImportSettings,
  PlanItem,
} from '@/types/caseImport';

const CHOICE_FIELDS: ChoiceField[] = ['priority', 'type', 'automationStatus'];
export const isChoice = (field: string): field is ChoiceField => (CHOICE_FIELDS as string[]).includes(field);

/** Each choice field's labels, by stored index. */
export type ChoiceLabels = Record<ChoiceField, string[]>;

/** A refusal rejects with the server's reason and its status as `cause`; anything else has no cause. */
async function post<T>(
  jwt: string,
  call: 'columns' | 'preview' | 'confirm',
  folderId: number,
  file: File,
  fields: Record<string, string>
): Promise<T> {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  body.append('file', file);
  const response = await fetch(`${Config.apiServer}/cases/import/${call}?folderId=${folderId}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${jwt}` },
    body,
  });
  if (response.ok) return response.json();
  const reason = (await response.json().catch(() => null))?.error;
  if (response.status < 500 && typeof reason === 'string') throw new Error(reason, { cause: response.status });
  throw new Error(`HTTP error! Status: ${response.status}`);
}

export const fetchImportColumns = (jwt: string, folderId: number, file: File, sheet?: string) =>
  post<ImportColumns>(jwt, 'columns', folderId, file, sheet === undefined ? {} : { sheet });

export const previewImport = (jwt: string, folderId: number, file: File, settings: ImportSettings) =>
  post<ImportPreview>(jwt, 'preview', folderId, file, { settings: JSON.stringify(settings) });

/** `skip` holds the row of every case left out. */
export const confirmImport = (
  jwt: string,
  folderId: number,
  file: File,
  settings: ImportSettings,
  fingerprint: string,
  skip: number[]
) =>
  post<ImportResult>(jwt, 'confirm', folderId, file, {
    settings: JSON.stringify(settings),
    fingerprint,
    skip: JSON.stringify(skip),
  });

/** Sends a column to a field, with a first guess for its values or its split. */
export function setColumnField(
  settings: ImportSettings,
  columns: ImportColumns['columns'],
  index: number,
  field: ImportField,
  labels: ChoiceLabels
): ImportSettings {
  const next = { ...settings, columns: settings.columns.map((c, i) => (i === index ? { ...c, field } : c)) };
  const { values } = columns[index];
  if (isChoice(field)) {
    const known = values.flatMap((text) => {
      const value = labels[field].findIndex((label) => label.toLowerCase() === text.toLowerCase());
      return value < 0 ? [] : [[text, value] as const];
    });
    next.values = { ...settings.values, [field]: Object.fromEntries(known) };
  }
  if (field === 'folder') {
    // "/" is never guessed: it also turns up inside names
    next.folderSplit = ([' > ', ' - '] as const).find((split) => values.some((v) => v.includes(split))) ?? null;
  }
  return next;
}

/** How many of the field's values have nothing chosen yet. */
export function unmatchedValues(settings: ImportSettings, columns: ImportColumns['columns'], field: ChoiceField) {
  const index = settings.columns.findIndex((c) => c.field === field);
  return index < 0 ? 0 : columns[index].valueCount - Object.keys(settings.values[field]).length;
}

const CONTEXT = 40;
const NEW_TEXT = 200;

/** Both texts without the long parts they share, so nothing that differs is hidden. */
export function changedPart(from: string, to: string): [string, string] {
  const shorter = Math.min(from.length, to.length);
  let start = 0;
  while (start < shorter && from[start] === to[start]) start++;
  let end = 0;
  while (end < shorter - start && from[from.length - 1 - end] === to[to.length - 1 - end]) end++;
  const cut = (text: string) => {
    const first = Math.max(0, start - CONTEXT);
    const last = Math.min(text.length, text.length - end + CONTEXT);
    return `${first > 0 ? '…' : ''}${text.slice(first, last)}${last < text.length ? '…' : ''}`;
  };
  return [cut(from), cut(to)];
}

type StepText = { step: string; result: string };

/** The preview's lines for one case; a new case has no `from`. */
export function describeChanges(
  item: PlanItem,
  { fields, step: stepLabel, empty }: ImportMessages,
  labels: ChoiceLabels
): { label: string; from: string | null; to: string }[] {
  const stepText = (s?: StepText) => {
    if (!s) return '';
    return s.result ? `${s.step} (${fields.stepResult}: ${s.result})` : s.step;
  };
  const text = (field: string, value: unknown) => {
    if (field === 'folder') return (value as string[]).join(' > ');
    return isChoice(field) ? labels[field][value as number] : String(value);
  };
  const lines = Object.entries(item.changes).flatMap(([field, { from, to }]) => {
    const label = fields[field as ImportField];
    if (field !== 'steps') return [{ label, from: from === null ? '' : text(field, from), to: text(field, to) }];
    const before = (from ?? []) as StepText[];
    const after = to as StepText[];
    return Array.from({ length: Math.max(before.length, after.length) }, (_, i) => ({
      label: stepLabel.replace('{number}', String(i + 1)),
      from: stepText(before[i]),
      to: stepText(after[i]),
    })).filter((s) => s.from !== s.to);
  });
  if (item.kind === 'create') {
    return lines
      .filter((l) => l.to && l.label !== fields.title)
      .map((l) => ({ ...l, from: null, to: l.to.length > NEW_TEXT ? `${l.to.slice(0, NEW_TEXT)}…` : l.to }));
  }
  return lines.map(({ label, ...line }) => {
    const [from, to] = changedPart(line.from, line.to);
    return { label, from: from || empty, to: to || empty };
  });
}
