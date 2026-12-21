export const MULTIPLE = Symbol('multiple');

/** The value every row shares, or MULTIPLE when they differ. */
export function commonValue<T>(rows: T[], pick: (r: T) => unknown): unknown | typeof MULTIPLE {
  const values = new Set(rows.map(pick));
  return values.size === 1 ? Array.from(values)[0] : MULTIPLE;
}
