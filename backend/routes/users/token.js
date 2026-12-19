import jwt from 'jsonwebtoken';
import { SECRET_KEY } from '../../config/config.js';

export const TOKEN_TTL_MS = 12 * 3600 * 1000;

// Never send the hash or the token version to clients.
export function publicUser(user) {
  const { password, tokenVersion, ...rest } = user.get({ plain: true });
  return rest;
}

export function issueToken(user) {
  const access_token = jwt.sign({ userId: user.id, tokenVersion: user.tokenVersion }, SECRET_KEY, {
    expiresIn: '12h',
  });
  return { access_token, expires_at: Date.now() + TOKEN_TTL_MS, user: publicUser(user) };
}
