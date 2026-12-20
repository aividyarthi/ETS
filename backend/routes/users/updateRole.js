import express from 'express';
import { DataTypes } from 'sequelize';
import defineUser from '../../models/users.js';
import authMiddleware from '../../middleware/auth.js';
import { roles } from './authSettings.js';
import { publicUser } from './token.js';
const router = express.Router();

export default function (sequelize) {
  const { verifySignedIn, verifyAdmin } = authMiddleware(sequelize);
  const User = defineUser(sequelize, DataTypes);

  router.put('/:userId/role', verifySignedIn, verifyAdmin, async (req, res) => {
    // param check
    const userId = req.params.userId;
    if (!userId) {
      return res.status(400).send('userId is required');
    }

    const { newRole } = req.body ?? {};
    if (newRole === undefined || newRole === null) {
      return res.status(400).send('newRole is required');
    }

    try {
      const adminRoleIndex = roles.findIndex((entry) => entry.uid === 'administrator');
      const userRoleIndex = roles.findIndex((entry) => entry.uid === 'user');

      const [status, body] = await sequelize.transaction(async (transaction) => {
        // Locks the active admins in id order: a concurrent admin change waits here, then sees this one's result.
        const admins = await User.findAll({
          where: { role: adminRoleIndex, isActive: true },
          order: [['id', 'ASC']],
          lock: transaction.LOCK.UPDATE,
          transaction,
        });
        if (!admins.some((a) => a.id === req.userId)) {
          return [403, 'Forbidden'];
        }
        const targetUser = await User.findByPk(userId, { lock: transaction.LOCK.UPDATE, transaction });
        if (!targetUser) {
          return [404, 'User not found'];
        }

        // At least one administrator is required.
        if (newRole === userRoleIndex && admins.length <= 1 && admins.some((a) => a.id === targetUser.id)) {
          return [400, 'At least one administrator is required.'];
        }

        await targetUser.update({ role: newRole }, { transaction });
        return [200, { user: publicUser(targetUser) }];
      });
      res.status(status).send(body);
    } catch (error) {
      console.error(error);
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
