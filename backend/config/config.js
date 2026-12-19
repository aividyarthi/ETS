const defaultDangerKey = 'test-plat-default-key';
const placeholders = ['your_secret_key_here', defaultDangerKey];

export const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:8000';
// Number of reverse proxies in front of the app; 0 means none.
export const TRUST_PROXY = Number(process.env.TRUST_PROXY ?? 0);

export function trustProxyProblem(raw) {
  if (raw === undefined || /^\d+$/.test(raw)) return null;
  return `TRUST_PROXY must be a non-negative integer (the number of reverse proxies), got "${raw}".`;
}
export const SECRET_KEY = process.env.SECRET_KEY || defaultDangerKey;

export function secretKeyProblem(key, isProd) {
  if (!isProd) return null;
  if (!key) return 'SECRET_KEY must be set in production (openssl rand -hex 32).';
  if (key.length < 32 || placeholders.includes(key)) {
    return 'SECRET_KEY must be at least 32 characters and not a placeholder (openssl rand -hex 32).';
  }
  return null;
}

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
