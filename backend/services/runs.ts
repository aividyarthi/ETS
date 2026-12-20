import { HttpError } from '../http/errors.js';
import { Run } from '../models/index.js';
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
  return Run.create({ ...fields(body), projectId }, { transaction: ctx.transaction });
}

export async function updateRun(ctx: WriteContext, runId: number, body: RunFields): Promise<Run> {
  const { transaction } = ctx;
  const run = await Run.findByPk(runId, { transaction });
  if (!run) throw new HttpError(404, 'Run not found');
  await run.update(fields(body), { transaction });
  return run;
}

export async function deleteRun(ctx: WriteContext, runId: number): Promise<void> {
  const { transaction } = ctx;
  const run = await Run.findByPk(runId, { transaction });
  if (!run) throw new HttpError(404, 'Run not found');
  await run.destroy({ transaction });
}
