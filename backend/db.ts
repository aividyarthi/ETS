import { Sequelize } from 'sequelize';
import { DATABASE_URL } from './config/config.js';

if (!DATABASE_URL) {
  throw new Error('DATABASE_URL is not set');
}
export const sequelize = new Sequelize(DATABASE_URL, {
  dialect: 'postgres',
  logging: false,
});
