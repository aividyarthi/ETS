import { createHash, randomBytes } from 'crypto';
import { HttpError } from '../http/errors.js';
import { ApiKey, type User } from '../models/index.js';
import { record, snapshot } from './audit.js';
import type { WriteContext } from './context.js';

/** Days a key can last. */
export const KEY_DAYS = [30, 90, 365];
const DAY_MS = 24 * 3600 * 1000;
const event = (action: string, key: ApiKey) => ({ action, entityType: 'api_key', entityId: key.id, projectId: null });

export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

/** The full key is in this answer only; the table keeps its hash. */
export async function createApiKey(
  ctx: WriteContext,
  user: User,
  name: string,
  days: number
): Promise<{ row: ApiKey; key: string }> {
  const key = `emts_${randomBytes(32).toString('base64url')}`;
  const row = await ApiKey.create(
    {
      userId: user.id,
      name,
      prefix: key.slice(0, 9),
      keyHash: hashKey(key),
      // as loaded at sign-in, never read again: a session that has just ended must not make a working key
      tokenVersion: user.tokenVersion,
      expiresAt: new Date(Date.now() + days * DAY_MS),
      lastUsedAt: null,
      revokedAt: null,
    },
    { transaction: ctx.transaction }
  );
  await record(ctx, { ...event('api_key.create', row), after: snapshot(row) });
  return { row, key };
}

/** The user's keys, newest first, without the revoked ones and those a password change ended. */
export const listApiKeys = (user: User): Promise<ApiKey[]> =>
  ApiKey.findAll({
    where: { userId: user.id, tokenVersion: user.tokenVersion, revokedAt: null },
    order: [['id', 'DESC']],
  });

/** Revoking a key again changes nothing. */
export async function revokeApiKey(ctx: WriteContext, userId: number, id: number): Promise<void> {
  const { transaction } = ctx;
  const row = await ApiKey.findOne({ where: { id, userId }, lock: transaction.LOCK.UPDATE, transaction });
  if (!row) throw new HttpError(404, { error: 'Key not found' });
  if (row.revokedAt) return;
  const before = snapshot(row);
  await row.update({ revokedAt: new Date() }, { transaction });
  await record(ctx, { ...event('api_key.revoke', row), before });
}
