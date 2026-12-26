import { QueryTypes } from 'sequelize';
import { sequelize } from '../db.js';
import type { WriteContext } from './context.js';

/** TC test case, TP test plan, TR test run. */
export type ItemKind = 'TC' | 'TP' | 'TR';

/** The ID people read and quote: HC-TC-7. */
export const itemRef = (projectKey: string, kind: ItemKind, number: number) => `${projectKey}-${kind}-${number}`;

/**
 * Takes the project's next numbers and answers the first. Deleted items keep theirs. The counter stays locked until
 * the write ends, so take numbers before the write's first audit event, or hold the events with `recordTogether`:
 * a write that has the audit lock and waits here can deadlock with one that does it the other way round.
 */
export async function takeNumbers(ctx: WriteContext, projectId: number, kind: ItemKind, count = 1): Promise<number> {
  const [{ last }] = await sequelize.query<{ last: number }>(
    `INSERT INTO "projectCounters" ("projectId", kind, last) VALUES (:projectId, :kind, :count)
     ON CONFLICT ("projectId", kind) DO UPDATE SET last = "projectCounters".last + :count RETURNING last`,
    { replacements: { projectId, kind, count }, type: QueryTypes.SELECT, transaction: ctx.transaction }
  );
  return last - count + 1;
}
