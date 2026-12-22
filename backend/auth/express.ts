import type { Request, RequestHandler } from 'express';
import { HttpError, sendHttpError } from '../http/errors.js';
import { User } from '../models/index.js';
import { authenticateToken } from './token.js';
import { checkAdmin, checkProjectAccess, checkReadOnly, type Level, type Source } from './access.js';

// Express middleware over the auth rules: an HttpError becomes the legacy response, anything else goes to next(err).
const adapt =
  (check: (req: Request) => Promise<void>): RequestHandler =>
  async (req, res, next) => {
    try {
      await check(req);
    } catch (err) {
      return err instanceof HttpError ? sendHttpError(res, err) : next(err);
    }
    next();
  };

/** Legacy verifySignedIn (false) / verifySignedInForPasswordChange (true): sets req.user and req.userId. */
export const signedIn = (allowPasswordChange: boolean) =>
  adapt(async (req) => {
    const user = await authenticateToken(req.header('Authorization'), allowPasswordChange);
    if (!allowPasswordChange) checkReadOnly(user, req.method);
    req.userId = user.id;
    req.user = user;
  });

/** Legacy verifyAdmin (runs after signedIn). */
export const requireAdmin = adapt(async (req) => {
  const user = req.user ?? (await User.findByPk(req.userId));
  if (!user) throw new HttpError(404, 'User not found');
  checkAdmin(user);
});

/** Legacy verifyProject<Level>From<X>Id (runs after signedIn). */
export const requireAccess = (level: Level, source: Source) =>
  adapt(async (req) => {
    if (!req.user) throw new Error('requireAccess must run after signedIn');
    await checkProjectAccess(req.user, level, source, req);
  });
