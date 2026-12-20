import express from 'express';
import bcrypt from 'bcrypt';
import { DataTypes } from 'sequelize';
import defineUser from '../../models/users.js';
import authMiddleware from '../../middleware/auth.js';
import { MIN_PASSWORD_LENGTH } from './authSettings.js';
import { issueToken } from './token.js';
const router = express.Router();

export default function (sequelize) {
  const { verifySignedInForPasswordChange } = authMiddleware(sequelize);
  const User = defineUser(sequelize, DataTypes);

  // Change user password
  router.put('/password', verifySignedInForPasswordChange, async (req, res) => {
    try {
      const userId = req.userId;
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res.status(400).send('Current password and new password are required');
      }

      if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
        return res.status(400).send(`New password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      }

      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).send('User not found');
      }

      // Verify current password
      const passwordMatch = await bcrypt.compare(currentPassword, user.password);
      if (!passwordMatch) {
        return res.status(400).send('Current password is incorrect');
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(newPassword, 10);
      // Bumped in SQL (ends other sessions), and only if the password is still the one checked above:
      // a reset that lands meanwhile wins.
      const [count, [updated]] = await User.update(
        { password: hashedPassword, mustChangePassword: false, tokenVersion: sequelize.literal('token_version + 1') },
        { where: { id: user.id, password: user.password }, returning: true }
      );
      if (count === 0) {
        return res.status(400).send('Current password is incorrect');
      }

      res.json(issueToken(updated));
    } catch (error) {
      console.error(error);
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
