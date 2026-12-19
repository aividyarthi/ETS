import express from 'express';
import { DataTypes } from 'sequelize';
import defineUser from '../../models/users.js';
import authMiddleware from '../../middleware/auth.js';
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

      const user = await User.findByPk(id);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      // Bumping tokenVersion kills tokens issued before the change, even after reactivation.
      await user.update(active ? { isActive: true } : { isActive: false, tokenVersion: user.tokenVersion + 1 });
      res.json({ user: publicUser(user) });
    } catch (error) {
      console.error(error);
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
