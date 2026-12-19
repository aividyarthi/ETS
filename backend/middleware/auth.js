import jwt from 'jsonwebtoken';
import { DataTypes } from 'sequelize';
import { roles } from '../routes/users/authSettings.js';
import { SECRET_KEY } from '../config/config.js';
import defineUser from '../models/users.js';

export default function authMiddleware(sequelize) {
  const User = defineUser(sequelize, DataTypes);

  /**
   * Verify user sined in
   *
   * If verification is successful, set userId in req.userId.
   */
  async function verifySignedIn(req, res, next) {
    const authHeader = req.header('Authorization');

    const token = authHeader?.split(' ')?.pop(); // delete 'Bearer '
    if (!token) {
      return res.status(401).json({ error: 'Access denied' });
    }

    try {
      const decoded = jwt.verify(token, SECRET_KEY);
      const user = await User.findByPk(decoded.userId);
      if (!user || !user.isActive || decoded.tokenVersion !== user.tokenVersion) {
        return res.status(401).json({ error: 'Invalid token' });
      }
      req.userId = user.id;
      req.user = user;
      next();
    } catch (error) {
      console.error('Token verification failed:', error);
      res.status(401).json({ error: 'Invalid token' });
    }
  }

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
    verifySignedInForPasswordChange: verifySignedIn, // Task 4 makes this differ
    verifyAdmin,
  };
}
