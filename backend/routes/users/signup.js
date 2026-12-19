import express from 'express';
const router = express.Router();
import { DataTypes } from 'sequelize';
import bcrypt from 'bcrypt';
import defineUser from '../../models/users.js';
import { issueToken } from './token.js';
import { roles, MIN_PASSWORD_LENGTH, normalizeEmail } from './authSettings.js';

export default function (sequelize) {
  const User = defineUser(sequelize, DataTypes);

  // Only the first user can sign up (as administrator); admins create every other account.
  router.post('/signup', async (req, res) => {
    try {
      const email = normalizeEmail(req.body.email);
      const { password, username } = req.body;
      if (!email || typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
        return res.status(400).json({ error: 'Invalid sign-up details' });
      }
      const hashedPassword = await bcrypt.hash(password, 10);

      const user = await sequelize.transaction(async (transaction) => {
        // Serializes concurrent first sign-ups so only one can pass the count check.
        await sequelize.query('SELECT pg_advisory_xact_lock(7301)', { transaction });
        if ((await User.count({ transaction })) > 0) return null;
        return User.create(
          {
            email,
            password: hashedPassword,
            username,
            role: roles.findIndex((entry) => entry.uid === 'administrator'),
          },
          { transaction }
        );
      });
      if (!user) {
        return res.status(403).json({ error: 'Sign-up is closed' });
      }

      res.status(200).json(issueToken(user));
    } catch (error) {
      console.error(error);
      res.status(500).send('Sign up failed');
    }
  });

  return router;
}
