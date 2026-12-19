import express from 'express';
const router = express.Router();
import { DataTypes } from 'sequelize';
import bcrypt from 'bcrypt';
import defineUser from '../../models/users.js';
import { issueToken } from './token.js';
import { normalizeEmail } from './authSettings.js';

export default function (sequelize) {
  const User = defineUser(sequelize, DataTypes);

  router.post('/signin', async (req, res) => {
    try {
      const { email, password } = req.body ?? {};
      const fail = (reason) => {
        console.warn('[auth] sign-in failed', { email, ip: req.ip, reason });
        return res.status(401).json({ error: 'Authentication failed' });
      };
      if (typeof email !== 'string' || typeof password !== 'string') return fail('invalid_input');
      const user = await User.findOne({
        where: {
          email: normalizeEmail(email),
        },
      });
      if (!user) return fail('unknown_email');
      if (!user.isActive) return fail('inactive');

      const passwordMatch = await bcrypt.compare(password, user.password);
      if (!passwordMatch) return fail('wrong_password');
      res.status(200).json(issueToken(user));
    } catch (error) {
      console.error(error);
      res.status(500).send('Sign up failed');
    }
  });

  return router;
}
