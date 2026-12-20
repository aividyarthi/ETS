import express from 'express';
const router = express.Router();
import { DataTypes } from 'sequelize';
import bcrypt from 'bcrypt';
import defineUser from '../../models/users.js';
import authMiddleware from '../../middleware/auth.js';
import { publicUser } from './token.js';
import { roles, MIN_PASSWORD_LENGTH, normalizeEmail } from './authSettings.js';

export default function (sequelize) {
  const { verifySignedIn, verifyAdmin } = authMiddleware(sequelize);
  const User = defineUser(sequelize, DataTypes);

  // Admin creates an account with a temporary password the user must change at first sign-in.
  router.post('/', verifySignedIn, verifyAdmin, async (req, res) => {
    try {
      const email = normalizeEmail(req.body.email);
      const { username, role, password } = req.body;
      if (
        !email ||
        typeof username !== 'string' ||
        !username.trim() ||
        typeof password !== 'string' ||
        password.length < MIN_PASSWORD_LENGTH ||
        !Number.isInteger(role) ||
        !roles[role]
      ) {
        return res.status(400).json({ error: 'Invalid user details' });
      }
      const user = await User.create({
        email,
        username: username.trim(),
        role,
        password: await bcrypt.hash(password, 10),
        mustChangePassword: true,
      });
      res.status(200).json({ user: publicUser(user) });
    } catch (error) {
      // The unique index on email is the duplicate check, so two requests at once can't both pass it.
      if (error.name === 'SequelizeUniqueConstraintError') {
        return res.status(409).json({ error: 'Email already exists' });
      }
      console.error(error);
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
