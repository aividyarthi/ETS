import { HttpError } from '../http/errors.js';
import { ApiKey, User } from '../models/index.js';
import { hashKey } from '../services/apiKeys.js';
import { isAuditor } from './access.js';
import { accessEnded } from './token.js';

const LAST_USED_STEP_MS = 60_000;
const refused = () => new HttpError(401, { error: 'This key is wrong, expired or revoked. Create a new one.' });

/** The owner of the personal key in an Authorization header. A key works only while its owner could sign in: else 401. */
export async function authenticateKey(header: string | undefined): Promise<User> {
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
    await row.update({ lastUsedAt: new Date() }, { silent: true });
  }
  return user;
}
