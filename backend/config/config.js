import { defaultDangerKey } from '../routes/users/authSettings.js';

export const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:8000';
export const SECRET_KEY = process.env.SECRET_KEY || defaultDangerKey;

export const IS_PROD = process.env.NODE_ENV === 'production';
export const PORT = process.env.PORT || 8001;
export const API_PATH = process.env.API_PATH || '/api';

export const DATABASE_URL = process.env.DATABASE_URL;

// Migrations run as the schema owner; the server connects with DATABASE_URL (app role).
const dbConfig = {
  url: process.env.DATABASE_OWNER_URL ?? DATABASE_URL,
  dialect: 'postgres',
  logging: false,
};

export default {
  development: dbConfig,
  test: dbConfig,
  production: dbConfig,
};
