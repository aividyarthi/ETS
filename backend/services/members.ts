import { Op } from 'sequelize';
import { HttpError } from '../http/errors.js';
import { Member, Run, RunCase, User } from '../models/index.js';
import { AUDITOR, memberRoles } from '../auth/settings.js';
import { record, recordChanges, snapshot } from './audit.js';
import type { WriteContext } from './context.js';

const roleIndex = (uid: string) => memberRoles.findIndex((entry) => entry.uid === uid);

// userId and role are cast: legacy passes a missing value through to the query (500), not a 400
export async function addMember(ctx: WriteContext, userId: number | undefined, projectId: number): Promise<Member> {
  const { transaction } = ctx;
  const existing = await Member.findOne({ where: { userId: userId as number, projectId }, transaction });
  if (existing) throw new HttpError(400, 'Record already exists');
  const member = await Member.create({ userId: userId as number, projectId, role: roleIndex('reporter') }, { transaction });
  await record(ctx, { action: 'member.add', entityType: 'member', entityId: member.id, projectId, after: snapshot(member) });
  return member;
}

export async function updateMemberRole(
  ctx: WriteContext,
  userId: number | undefined,
  projectId: number,
  role: number | undefined
): Promise<Member> {
  const { transaction } = ctx;
  const member = await Member.findOne({ where: { userId: userId as number, projectId }, transaction });
  if (!member) throw new HttpError(404, 'Member not found');
  const user = await User.findByPk(member.userId, { attributes: ['role'], transaction });
  if (user?.role === AUDITOR) throw new HttpError(400, { error: 'An auditor has no project role to change' });
  const before = snapshot(member);
  await member.update({ role: role as number }, { transaction });
  const entry = { action: 'member.role_change', entityType: 'member', entityId: member.id, projectId };
  await recordChanges(ctx, entry, before, snapshot(member));
  return member;
}

/** Remove the member and clear their run case assignments in this project; signed-off runs keep theirs. */
export async function removeMember(ctx: WriteContext, userId: number, projectId: number): Promise<void> {
  const { transaction } = ctx;
  const member = await Member.findOne({ where: { userId, projectId }, transaction });
  if (!member) throw new HttpError(404, 'Member not found');
  // 4 = done (signed off). FOR SHARE, like assertRunOpen: no sign-off lands before the update below
  const runs = await Run.findAll({
    where: { projectId, state: { [Op.or]: [{ [Op.ne]: 4 }, { [Op.is]: null }] } },
    attributes: ['id'],
    order: [['id', 'ASC']],
    lock: transaction.LOCK.SHARE,
    transaction,
  });
  let unassignedRunCaseIds: number[] = [];
  if (runs.length > 0) {
    const where = { runId: runs.map((r) => r.id), assigneeUserId: userId };
    unassignedRunCaseIds = (await RunCase.findAll({ where, attributes: ['id'], order: [['id', 'ASC']], transaction })).map((rc) => rc.id);
    await RunCase.update({ assigneeUserId: null }, { where, transaction });
  }
  await member.destroy({ transaction });
  const entry = { action: 'member.remove', entityType: 'member', entityId: member.id, projectId };
  await record(ctx, { ...entry, before: { ...snapshot(member), unassignedRunCaseIds } });
}
