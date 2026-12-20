import express from 'express';
import bcrypt from 'bcrypt';
import { DataTypes } from 'sequelize';
import defineUser from '../../models/users.js';
import authMiddleware from '../../middleware/auth.js';
import { MIN_PASSWORD_LENGTH } from './authSettings.js';
const router = express.Router();

export default function (sequelize) {
  const { verifySignedIn, verifyAdmin } = authMiddleware(sequelize);
  const User = defineUser(sequelize, DataTypes);

  // Admin resets another user's password
  router.put('/:id/password', verifySignedIn, verifyAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { newPassword } = req.body;

      if (!newPassword) {
        return res.status(400).send('New password is required');
      }

      if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
        return res.status(400).send(`New password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      // Bumped in SQL so concurrent changes each end the sessions before them.
      const [count] = await User.update(
        { password: hashedPassword, mustChangePassword: true, tokenVersion: sequelize.literal('token_version + 1') },
        { where: { id } }
      );
      if (count === 0) {
        return res.status(404).send('User not found');
      }

      return res.json({ user: { id: Number(id) } });
    } catch (error) {
      console.error(error);
      return res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
