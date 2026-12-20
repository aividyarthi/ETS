import { signedIn, requireAdmin } from '../auth/express.js';

// Thin adapter: the rules live in auth/. The sequelize argument is kept so route files stay unchanged.
export default function authMiddleware() {
  return {
    verifySignedIn: signedIn(false),
    verifySignedInForPasswordChange: signedIn(true),
    verifyAdmin: requireAdmin,
  };
}
