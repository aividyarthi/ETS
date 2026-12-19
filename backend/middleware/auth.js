import jwt from 'jsonwebtoken';
import { DataTypes } from 'sequelize';
import { roles } from '../routes/users/authSettings.js';
import { SECRET_KEY } from '../config/config.js';
import defineUser from '../models/users.js';

export default function authMiddleware(sequelize) {
  const User = defineUser(sequelize, DataTypes);

  /**
   * Build a sign-in check. It verifies the JWT, reloads the user (401 if missing, inactive or
   * the token version is stale) and sets req.userId and req.user. Unless allowPasswordChange,
   * a user who must change their password gets 403 PASSWORD_CHANGE_REQUIRED.
   */
  const signedIn = (allowPasswordChange) => async (req, res, next) => {
    const authHeader = req.header('Authorization');

    const token = authHeader?.split(' ')?.pop(); // delete 'Bearer '
    if (!token) {
      return res.status(401).json({ error: 'Access denied' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, SECRET_KEY);
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) {
        return res.status(401).json({ error: 'Invalid token' });
      }
      console.error('Token verification failed:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }

    try {
      const user = await User.findByPk(decoded.userId);
      if (!user || !user.isActive || decoded.tokenVersion !== user.tokenVersion) {
        return res.status(401).json({ error: 'Invalid token' });
      }
      if (user.mustChangePassword && !allowPasswordChange) {
        return res.status(403).json({ error: 'Password change required', code: 'PASSWORD_CHANGE_REQUIRED' });
      }
      req.userId = user.id;
      req.user = user;
      next();
    } catch (error) {
      console.error('Loading user failed:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  };
  const verifySignedIn = signedIn(false);
  const verifySignedInForPasswordChange = signedIn(true);

  /**
   * Verify user is admin
   * (have to be called after verifySignedIn() middleware)
   */
  async function verifyAdmin(req, res, next) {
    const user = req.user ?? (await User.findByPk(req.userId));
    if (!user) {
      return res.status(404).send('User not found');
    }

    // if project is private, only project owner can access
    const adminRoleIndex = roles.findIndex((entry) => entry.uid === 'administrator');
    if (user.role !== adminRoleIndex) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    next();
  }

  return {
    verifySignedIn,
    verifySignedInForPasswordChange,
    verifyAdmin,
  };
}
