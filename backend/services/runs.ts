import { HttpError } from '../http/errors.js';
import { Run } from '../models/index.js';
import { record, recordChanges, snapshot } from './audit.js';
import type { WriteContext } from './context.js';

export interface RunFields {
  name?: string | null;
  /** A string column; the frontend sends the number 0 on create. */
  configurations?: string | number | null;
  description?: string | null;
  state?: number | null;
}

// Cast: legacy passes the body through to the DB (a number configurations is stored as text, a null name is a 500).
const fields = ({ name, configurations, description, state }: RunFields) => ({
  name: name as string,
  configurations: configurations as string | null,
  description,
  state,
});

export async function createRun(ctx: WriteContext, projectId: number, body: RunFields): Promise<Run> {
  const run = await Run.create({ ...fields(body), projectId }, { transaction: ctx.transaction });
  await record(ctx, { action: 'run.create', entityType: 'run', entityId: run.id, projectId, after: snapshot(run) });
  return run;
}

export async function updateRun(ctx: WriteContext, runId: number, body: RunFields): Promise<Run> {
  const { transaction } = ctx;
  const run = await Run.findByPk(runId, { transaction });
  if (!run) throw new HttpError(404, 'Run not found');
  const before = snapshot(run);
  await run.update(fields(body), { transaction });
  const entry = { action: 'run.update', entityType: 'run', entityId: runId, projectId: run.projectId };
  // the stored row, not the instance: configurations is sent as a number but stored as text
  await recordChanges(ctx, entry, before, snapshot((await Run.findByPk(runId, { transaction })) as Run));
  return run;
}

export async function deleteRun(ctx: WriteContext, runId: number): Promise<void> {
  const { transaction } = ctx;
  const run = await Run.findByPk(runId, { transaction });
  if (!run) throw new HttpError(404, 'Run not found');
  await run.destroy({ transaction });
  const entry = { action: 'run.delete', entityType: 'run', entityId: runId, projectId: run.projectId };
  await record(ctx, { ...entry, before: snapshot(run) });
}
