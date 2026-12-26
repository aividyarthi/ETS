/** TC test case, TP test plan, TR test run. */
export type ItemKind = 'TC' | 'TP' | 'TR';

/** The ID people read and quote, HC-TC-7; empty until the project's key and the item (number 0) are loaded. */
export const itemRef = (projectKey: string, kind: ItemKind, number: number) =>
  projectKey && number ? `${projectKey}-${kind}-${number}` : '';
