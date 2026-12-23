import { HttpError } from '../http/errors.js';
import { ApiKey, User } from '../models/index.js';
import { hashKey } from '../services/apiKeys.js';
import { isAuditor } from './access.js';
import { accessEnded } from './token.js';

const LAST_USED_STEP_MS = 60_000;
const refused = () => new HttpError(401, { error: 'This key is wrong, expired or revoked. Create a new one.' });

/**
 * The owner of the personal key in an Authorization header. A key works only while its owner could sign in: else 401.
 * Throws nothing but HttpError: a database error would carry the key's hash.
 */
export async function authenticateKey(header: string | undefined): Promise<User> {
  try {
    return await ownerOf(header);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('Checking a key failed:', error instanceof Error ? error.message : error);
    throw new HttpError(500, { error: 'Internal Server Error' });
  }
}

async function ownerOf(header: string | undefined): Promise<User> {
  // a pasted key often brings a space or a line break
  const key = /^\s*Bearer\s+(emts_\S+)\s*$/i.exec(header ?? '')?.[1];
  const row = key && (await ApiKey.findOne({ where: { keyHash: hashKey(key), revokedAt: null } }));
  if (!row || row.expiresAt.getTime() <= Date.now()) throw refused();
  const user = await User.findByPk(row.userId);
  if (
    !user ||
    !user.isActive ||
    user.mustChangePassword ||
    isAuditor(user) ||
    accessEnded(user) ||
    row.tokenVersion !== user.tokenVersion
  ) {
    throw refused();
  }
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() >= LAST_USED_STEP_MS) {
    // the condition refuses a key revoked since it was read
    const [count] = await ApiKey.update(
      { lastUsedAt: new Date() },
      { where: { id: row.id, revokedAt: null }, silent: true }
    );
    if (count === 0) throw refused();
  }
  return user;
}
