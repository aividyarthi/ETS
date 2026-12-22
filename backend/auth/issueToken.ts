import jwt from 'jsonwebtoken';
import { SECRET_KEY } from '../config/config.js';
import type { User } from '../models/index.js';

export const TOKEN_TTL_MS = 12 * 3600 * 1000;

/** A user as clients see it: every column but the password hash and the token version. */
export interface PublicUser {
  id: number;
  email: string;
  username: string;
  role: number;
  avatarPath: string | null;
  locale: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  /** YYYY-MM-DD, an auditor's last day (UTC); null for everyone else. */
  accessUntil: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TokenResponse {
  access_token: string;
  expires_at: number;
  user: PublicUser;
}

// An allowlist, so the hash, the token version and any later secret column never reach clients.
export function publicUser(user: User): PublicUser {
  const { id, email, username, role, avatarPath, locale, isActive, mustChangePassword, accessUntil } = user;
  const { createdAt, updatedAt } = user;
  return {
    id,
    email,
    username,
    role,
    avatarPath,
    locale,
    isActive,
    mustChangePassword,
    accessUntil,
    createdAt,
    updatedAt,
  };
}

export function issueToken(user: User): TokenResponse {
  const access_token = jwt.sign({ userId: user.id, tokenVersion: user.tokenVersion }, SECRET_KEY, {
    expiresIn: '12h',
  });
  return { access_token, expires_at: Date.now() + TOKEN_TTL_MS, user: publicUser(user) };
}
