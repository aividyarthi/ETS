import type express from 'express';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { canEditProject, canSeeProject } from '../auth/access.js';
import { HttpError, isRunLocked, runLocked } from '../http/errors.js';
import { Member, Project, type User } from '../models/index.js';

/** One call: `req` for the write context, `user` the key's owner. */
export interface Caller {
  req: express.Request;
  user: User;
}

/** An id column's range: anything else would reach Postgres and fail as a crash. */
export const id = z.number().int().positive().max(2147483647);

/** Which page of an answer; the first when left out. */
export const page = z.number().int().positive().default(1);

export const PAGE = 50;

/** The counts of a paged answer, and where its rows are. */
export const paging = (total: number, number: number, size = PAGE) => ({
  counts: { total, page: number, pages: Math.ceil(total / size) },
  offset: (number - 1) * size,
  limit: size,
});

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });

/** The sentence to send back for a refusal; null for anything unexpected. */
function refusal(err: unknown): string | null {
  const known = isRunLocked(err) ? runLocked() : err;
  if (!(known instanceof HttpError) || known.status >= 500) return null;
  const { body } = known;
  if (typeof body === 'string') return body;
  return 'error' in body && typeof body.error === 'string' ? body.error : JSON.stringify(body);
}

/** Registers a tool that answers `run`'s value as JSON, or a refusal the assistant can act on. */
export function addTool<S extends z.ZodObject>(
  server: McpServer,
  name: string,
  config: { description: string; input: S; readOnly: boolean; overwrites?: boolean },
  run: (args: z.output<S>) => Promise<unknown>
): void {
  const { description, input, readOnly, overwrites = false } = config;
  const annotations = { readOnlyHint: readOnly, destructiveHint: overwrites, openWorldHint: false };
  const handler = async (args: unknown) => {
    try {
      return text(JSON.stringify(await run(args as z.output<S>)));
    } catch (err) {
      const reason = refusal(err);
      if (reason === null) console.error(`[mcp] ${name} failed:`, err);
      return { ...text(reason ?? 'Something went wrong on the server. Nothing was changed.'), isError: true };
    }
  };
  server.registerTool(name, { description, inputSchema: input as z.ZodObject, annotations }, handler);
}

/** The refusal for an archived project, for its owner and members; null when it isn't archived or isn't theirs. */
export async function archivedRefusal({ user }: Caller, projectId: number): Promise<HttpError | null> {
  const project = await Project.findByPk(projectId, { paranoid: false });
  if (!project?.deletedAt) return null;
  const theirs = project.userId === user.id || (await Member.count({ where: { projectId, userId: user.id } })) > 0;
  return theirs ? new HttpError(403, `Project ${projectId} was archived.`) : null;
}

/** Refuses a project the caller can't see, without telling whether it exists. */
export async function checkVisible(caller: Caller, projectId: number): Promise<void> {
  if (await canSeeProject(caller.user, projectId)) return;
  const archived = await archivedRefusal(caller, projectId);
  if (archived) throw archived;
  throw new HttpError(404, `There is no project ${projectId} you can see. list_projects shows them.`);
}

/** Refuses a project whose cases and plans the caller can't change. */
export async function checkWritable(caller: Caller, projectId: number): Promise<void> {
  await checkVisible(caller, projectId);
  if (await canEditProject(caller.user, projectId)) return;
  throw new HttpError(
    403,
    `You can only read project ${projectId}: its owner, a manager or a developer can change it.`
  );
}
