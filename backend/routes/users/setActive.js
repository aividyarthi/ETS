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

  router.put('/:id/active', verifySignedIn, verifyAdmin, async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { active } = req.body ?? {};
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'id must be a positive integer' });
      }
      if (typeof active !== 'boolean') {
        return res.status(400).json({ error: 'active must be a boolean' });
      }
      if (!active && id === req.userId) {
        return res.status(400).json({ error: 'You cannot deactivate yourself' });
      }

      const adminRoleIndex = roles.findIndex((entry) => entry.uid === 'administrator');
      const [status, body] = await sequelize.transaction(async (transaction) => {
        // Locks the active admins in id order: a concurrent admin change waits here, then sees this one's result.
        const admins = await User.findAll({
          where: { role: adminRoleIndex, isActive: true },
          order: [['id', 'ASC']],
          lock: transaction.LOCK.UPDATE,
          transaction,
        });
        if (!admins.some((a) => a.id === req.userId)) {
          return [403, { error: 'Forbidden' }];
        }
        const user = await User.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
        if (!user) {
          return [404, { error: 'User not found' }];
        }
        if (!active && admins.length <= 1 && admins.some((a) => a.id === id)) {
          return [400, { error: 'At least one administrator is required.' }];
        }

        // Bumping tokenVersion kills tokens issued before the change, even after reactivation.
        await user.update(active ? { isActive: true } : { isActive: false, tokenVersion: user.tokenVersion + 1 }, {
          transaction,
        });
        return [200, { user: publicUser(user) }];
      });
      res.status(status).json(body);
    } catch (error) {
      console.error(error);
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
