/** Table display choices remembered per browser. */
export type TableSettings = { groupByFolder: boolean; hiddenColumns: string[] };

const DEFAULTS: TableSettings = { groupByFolder: true, hiddenColumns: [] };
const storageKey = (key: string) => `ets.table.${key}`;

export function loadTableSettings(key: string): TableSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(key)) ?? 'null');
    if (typeof stored?.groupByFolder !== 'boolean' || !Array.isArray(stored.hiddenColumns)) return { ...DEFAULTS };
    return {
      groupByFolder: stored.groupByFolder,
      hiddenColumns: stored.hiddenColumns.filter((c: unknown) => typeof c === 'string'),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveTableSettings(key: string, settings: TableSettings): void {
  localStorage.setItem(storageKey(key), JSON.stringify(settings));
}
