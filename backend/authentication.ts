import type express from 'express';
import { HttpError } from './http/errors.js';
import type { User } from './models/index.js';
import { authenticateToken } from './auth/token.js';
import {
  checkAdmin,
  checkAuditReader,
  checkProjectAccess,
  checkReadOnly,
  type Level,
  type Source,
} from './auth/access.js';

declare global {
  namespace Express {
    interface Request {
      user?: User;
      userId?: number;
      requestId?: string;
      /** Signed in with a personal key: history shows it. */
      viaApi?: boolean;
    }
  }
}

/**
 * tsoa @Security handler. 'jwt' is verifySignedIn, 'jwtAllowPasswordChange' is verifySignedInForPasswordChange.
 * Scopes run in order and all must pass: 'admin' (verifyAdmin), 'auditReader' or '<level>:<source>' (verifyProject<Level>From<X>Id).
 */
export async function expressAuthentication(
  request: express.Request,
  securityName: 'jwt' | 'jwtAllowPasswordChange',
  scopes: string[] = []
): Promise<User> {
  try {
    if (securityName !== 'jwt' && securityName !== 'jwtAllowPasswordChange') {
      throw new Error(`unknown security name ${securityName}`);
    }
    const allowPasswordChange = securityName === 'jwtAllowPasswordChange';
    const user = await authenticateToken(request.header('Authorization'), allowPasswordChange);
    // the one write an auditor may do is change their own password
    if (!allowPasswordChange) checkReadOnly(user, request.method);
    for (const scope of scopes) {
      if (scope === 'admin') {
        checkAdmin(user);
        continue;
      }
      if (scope === 'auditReader') {
        checkAuditReader(user);
        continue;
      }
      const match = /^(\w+):(\w+)$/.exec(scope);
      if (!match) throw new Error(`malformed security scope "${scope}"`);
      await checkProjectAccess(user, match[1] as Level, match[2] as Source, request);
    }
    return user;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    // tsoa answers a plain Error with 401; keep the 500 that errorHandler gives unexpected errors.
    console.error(err);
    throw new HttpError(500, { error: 'Internal Server Error' });
  }
}
