import { roles } from '../auth/settings.js';
import { Member, Project, User } from '../models/index.js';
import type { WriteContext } from './context.js';

const ADMIN = roles.findIndex((entry) => entry.uid === 'administrator');

/** A member, the project's creator or an administrator: who may own a case or be assigned a run case. */
export async function isProjectPerson(ctx: WriteContext | null, projectId: number, userId: number): Promise<boolean> {
  const transaction = ctx?.transaction;
  if (await Member.findOne({ where: { userId, projectId }, transaction })) return true;
  const project = await Project.findByPk(projectId, { transaction });
  if (project?.userId === userId) return true;
  return (await User.findByPk(userId, { attributes: ['role'], transaction }))?.role === ADMIN;
}
