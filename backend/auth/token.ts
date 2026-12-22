import jwt from 'jsonwebtoken';
import { SECRET_KEY } from '../config/config.js';
import { HttpError } from '../http/errors.js';
import { User } from '../models/index.js';
import { today } from './settings.js';

const internal = () => new HttpError(500, { error: 'Internal Server Error' });
const invalid = () => new HttpError(401, { error: 'Invalid token' });

/** The account's last day (UTC) is over. */
export const accessEnded = (user: User): boolean => !!user.accessUntil && user.accessUntil < today();

/**
 * Verify the JWT in an Authorization header and reload its user: 401 if the token is missing or bad, or the user
 * is missing, inactive, past its end date or its token version is stale. Unless allowPasswordChange, a user who must change the
 * password gets 403 PASSWORD_CHANGE_REQUIRED.
 */
export async function authenticateToken(header: string | undefined, allowPasswordChange: boolean): Promise<User> {
  const token = header?.split(' ')?.pop(); // delete 'Bearer '
  if (!token) throw new HttpError(401, { error: 'Access denied' });

  let decoded: jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, SECRET_KEY) as jwt.JwtPayload;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) throw invalid();
    console.error('Token verification failed:', error);
    throw internal();
  }

  let user: User | null;
  try {
    user = await User.findByPk(decoded.userId);
  } catch (error) {
    console.error('Loading user failed:', error);
    throw internal();
  }
  if (!user || !user.isActive || accessEnded(user) || decoded.tokenVersion !== user.tokenVersion) throw invalid();
  if (user.mustChangePassword && !allowPasswordChange) {
    throw new HttpError(403, { error: 'Password change required', code: 'PASSWORD_CHANGE_REQUIRED' });
  }
  return user;
}
