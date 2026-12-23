import { AUDITOR, roles } from '../auth/settings.js';
import { Member, Project, User } from '../models/index.js';
import type { WriteContext } from './context.js';

const ADMIN = roles.findIndex((entry) => entry.uid === 'administrator');

/** A member, the project's creator or an administrator: who may own a case. Never an auditor. */
export async function isProjectPerson(ctx: WriteContext | null, projectId: number, userId: number): Promise<boolean> {
  const transaction = ctx?.transaction;
  const role = (await User.findByPk(userId, { attributes: ['role'], transaction }))?.role;
  if (role === AUDITOR) return false;
  if (role === ADMIN) return true;
  if (await Member.findOne({ where: { userId, projectId }, transaction })) return true;
  const project = await Project.findByPk(projectId, { transaction });
  return project?.userId === userId;
}

/** Which of these users can be assigned a run case: project people whose account is active. */
export async function assignableIds(
  ctx: WriteContext,
  projectId: number,
  userIds: Iterable<number | null>
): Promise<Set<number>> {
  const id = [...new Set(userIds)].filter((v) => v !== null);
  const active = await User.findAll({
    where: { id, isActive: true },
    attributes: ['id'],
    transaction: ctx.transaction,
  });
  const ids = new Set<number>();
  for (const user of active) if (await isProjectPerson(ctx, projectId, user.id)) ids.add(user.id);
  return ids;
}
