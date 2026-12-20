import { HttpError } from '../http/errors.js';
import { Project } from '../models/index.js';
import type { WriteContext } from './context.js';

export interface ProjectFields {
  name?: string | null;
  detail?: string | null;
  isPublic?: boolean | null;
}

// name and isPublic are cast: legacy passes a missing or null value through to the DB (500), not a 400
export async function createProject(ctx: WriteContext, userId: number, body: ProjectFields): Promise<Project> {
  const { name, detail, isPublic } = body;
  return Project.create(
    { name: name as string, detail: detail ?? null, isPublic: isPublic as boolean, userId },
    { transaction: ctx.transaction }
  );
}

export async function updateProject(ctx: WriteContext, projectId: number, body: ProjectFields): Promise<Project> {
  const { transaction } = ctx;
  const project = await Project.findByPk(projectId, { transaction });
  if (!project) throw new HttpError(404, 'Project not found');
  const { name, detail, isPublic } = body;
  await project.update({ name: name as string, detail, isPublic: isPublic as boolean }, { transaction });
  return project;
}

export async function deleteProject(ctx: WriteContext, projectId: number): Promise<void> {
  const { transaction } = ctx;
  const project = await Project.findByPk(projectId, { transaction });
  if (!project) throw new HttpError(404, 'Project not found');
  // only the project is marked: everything under it is reached through the project's access check, which now 404s
  await project.destroy({ transaction });
}
