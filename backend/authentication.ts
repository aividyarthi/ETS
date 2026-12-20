import type { User } from './models/index.js';

declare global {
  namespace Express {
    interface Request {
      user?: User;
      userId?: number;
    }
  }
}

export {};
