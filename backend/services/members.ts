import { HttpError } from '../http/errors.js';
import { Member, Run, RunCase } from '../models/index.js';
import { memberRoles } from '../routes/users/authSettings.js';
import type { WriteContext } from './context.js';

const roleIndex = (uid: string) => memberRoles.findIndex((entry) => entry.uid === uid);

// userId and role are cast: legacy passes a missing value through to the query (500), not a 400
export async function addMember(ctx: WriteContext, userId: number | undefined, projectId: number): Promise<Member> {
  const { transaction } = ctx;
  const existing = await Member.findOne({ where: { userId: userId as number, projectId }, transaction });
  if (existing) throw new HttpError(400, 'Record already exists');
  return Member.create({ userId: userId as number, projectId, role: roleIndex('reporter') }, { transaction });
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
  await member.update({ role: role as number }, { transaction });
  return member;
}

/** Remove the member and clear their run case assignments in this project. */
export async function removeMember(ctx: WriteContext, userId: number, projectId: number): Promise<void> {
  const { transaction } = ctx;
  const member = await Member.findOne({ where: { userId, projectId }, transaction });
  if (!member) throw new HttpError(404, 'Member not found');
  const runs = await Run.findAll({ where: { projectId }, attributes: ['id'], transaction });
  if (runs.length > 0) {
    await RunCase.update(
      { assigneeUserId: null },
      { where: { runId: runs.map((r) => r.id), assigneeUserId: userId }, transaction }
    );
  }
  await member.destroy({ transaction });
}
