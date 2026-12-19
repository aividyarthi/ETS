import express from 'express';
const router = express.Router();
import { DataTypes } from 'sequelize';
import defineUser from '../../models/users.js';

export default function (sequelize) {
  const User = defineUser(sequelize, DataTypes);

  router.get('/signup-open', async (req, res) => {
    try {
      res.json({ open: (await User.count()) === 0 });
    } catch (error) {
      console.error(error);
      res.status(500).send('Internal Server Error');
    }
  });

  return router;
}
