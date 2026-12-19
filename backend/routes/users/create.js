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
        !username ||
        typeof password !== 'string' ||
        password.length < MIN_PASSWORD_LENGTH ||
        !Number.isInteger(role) ||
        !roles[role]
      ) {
        return res.status(400).json({ error: 'Invalid user details' });
      }
      if (await User.findOne({ where: { email } })) {
        return res.status(409).json({ error: 'Email already exists' });
      }
      const user = await User.create({
        email,
        username,
        role,
        password: await bcrypt.hash(password, 10),
        mustChangePassword: true,
      });
      res.status(200).json({ user: publicUser(user) });
    } catch (error) {
      console.error(error);
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
