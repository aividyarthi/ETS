import { sequelize } from '../db.js';
import { HttpError } from '../http/errors.js';
import { User } from '../models/index.js';
import { roles } from '../auth/settings.js';
import type { WriteContext } from './context.js';

const roleIndex = (uid: string) => roles.findIndex((entry) => entry.uid === uid);
const bumpTokenVersion = () => sequelize.literal('token_version + 1');

/** Only the first user signs up, as administrator; null once any user exists. */
export async function createFirstAdmin(
  ctx: WriteContext,
  email: string,
  passwordHash: string,
  username: unknown
): Promise<User | null> {
  const { transaction } = ctx;
  // Serializes concurrent first sign-ups so only one can pass the count check.
  await sequelize.query('SELECT pg_advisory_xact_lock(7301)', { transaction });
  if ((await User.count({ transaction })) > 0) return null;
  // username is not checked here (legacy): a missing one fails the NOT NULL column
  return User.create(
    { email, password: passwordHash, username: username as string, role: roleIndex('administrator') },
    { transaction }
  );
}

/** Admin-created account with a temporary password the user must change at first sign-in. */
export async function createUser(
  ctx: WriteContext,
  fields: { email: string; username: string; role: number; passwordHash: string }
): Promise<User> {
  try {
    return await User.create(
      {
        email: fields.email,
        username: fields.username,
        role: fields.role,
        password: fields.passwordHash,
        mustChangePassword: true,
      },
      { transaction: ctx.transaction }
    );
  } catch (error) {
    // The unique index on email is the duplicate check, so two requests at once can't both pass it.
    if (error instanceof Error && error.name === 'SequelizeUniqueConstraintError') {
      throw new HttpError(409, { error: 'Email already exists' });
    }
    throw error;
  }
}

/** First SSO sign-in: the first user ever becomes administrator. */
export async function createSsoUser(ctx: WriteContext, email: string, username: string): Promise<User> {
  const { transaction } = ctx;
  const role = (await User.count({ transaction })) > 0 ? roleIndex('user') : roleIndex('administrator');
  // shortcut: a random non-bcrypt string (legacy), so password sign-in never matches; SSO users have no password
  return User.create({ email, password: Math.random().toString(36), username, role }, { transaction });
}

export async function updateUsername(ctx: WriteContext, user: User, username: string): Promise<void> {
  await user.update({ username }, { transaction: ctx.transaction });
}

export async function updateLocale(ctx: WriteContext, user: User, locale: string): Promise<void> {
  await user.update({ locale }, { transaction: ctx.transaction });
}

export async function setAvatar(ctx: WriteContext, user: User, avatarPath: string | null): Promise<void> {
  await user.update({ avatarPath }, { transaction: ctx.transaction });
}

/**
 * Own password change. Bumps tokenVersion in SQL (ends other sessions), and only if the password is still the one
 * checked: a reset that lands meanwhile wins and this returns null.
 */
export async function changeOwnPassword(ctx: WriteContext, user: User, passwordHash: string): Promise<User | null> {
  const [count, rows] = await User.update(
    { password: passwordHash, mustChangePassword: false, tokenVersion: bumpTokenVersion() },
    { where: { id: user.id, password: user.password }, returning: true, transaction: ctx.transaction }
  );
  return count === 0 ? null : rows[0];
}

/** Admin reset: forces a change and ends the user's sessions. False when the user does not exist. */
export async function resetPassword(ctx: WriteContext, id: number, passwordHash: string): Promise<boolean> {
  const [count] = await User.update(
    { password: passwordHash, mustChangePassword: true, tokenVersion: bumpTokenVersion() },
    { where: { id }, transaction: ctx.transaction }
  );
  return count > 0;
}

// Locks the active admins in id order: a concurrent admin change waits here, then sees this one's result.
async function lockAdmins(ctx: WriteContext): Promise<User[]> {
  const { transaction } = ctx;
  return User.findAll({
    where: { role: roleIndex('administrator'), isActive: true },
    order: [['id', 'ASC']],
    lock: transaction.LOCK.UPDATE,
    transaction,
  });
}

/** String bodies are text, as legacy sent them. */
export async function setRole(ctx: WriteContext, actorId: number, userId: number, newRole: number): Promise<User> {
  const { transaction } = ctx;
  const admins = await lockAdmins(ctx);
  if (!admins.some((a) => a.id === actorId)) throw new HttpError(403, 'Forbidden');
  const target = await User.findByPk(userId, { lock: transaction.LOCK.UPDATE, transaction });
  if (!target) throw new HttpError(404, 'User not found');
  // At least one administrator is required.
  if (newRole === roleIndex('user') && admins.length <= 1 && admins.some((a) => a.id === target.id)) {
    throw new HttpError(400, 'At least one administrator is required.');
  }
  await target.update({ role: newRole }, { transaction });
  return target;
}

export async function setActive(ctx: WriteContext, actorId: number, id: number, active: boolean): Promise<User> {
  const { transaction } = ctx;
  const admins = await lockAdmins(ctx);
  if (!admins.some((a) => a.id === actorId)) throw new HttpError(403, { error: 'Forbidden' });
  const user = await User.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
  if (!user) throw new HttpError(404, { error: 'User not found' });
  if (!active && admins.length <= 1 && admins.some((a) => a.id === id)) {
    throw new HttpError(400, { error: 'At least one administrator is required.' });
  }
  // Bumping tokenVersion kills tokens issued before the change, even after reactivation.
  await user.update(active ? { isActive: true } : { isActive: false, tokenVersion: user.tokenVersion + 1 }, {
    transaction,
  });
  return user;
}
