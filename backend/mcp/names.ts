import { z } from 'zod';
import { automationStatus, priorities, testTypes } from '../config/enums.js';

/** Assistants read and write names; the database keeps their position in the list. */
const names = (list: string[]) => ({
  input: z.enum(list).transform((name) => list.indexOf(name)),
  nameOf: (stored: number | null): string | null => (stored === null ? null : (list[stored] ?? null)),
});

export const caseNames = {
  priority: names(priorities),
  type: names(testTypes),
  automationStatus: names(automationStatus),
};
