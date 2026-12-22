import express from 'express';
import { auth, type ConfigParams } from 'express-openid-connect';
import { API_PATH, FRONTEND_ORIGIN, IS_PROD, PORT, SECRET_KEY } from '../../config/config.js';
import { normalizeEmail } from '../../auth/settings.js';
import { issueToken } from '../../auth/issueToken.js';
import { accessEnded } from '../../auth/token.js';
import { sequelize } from '../../db.js';
import { User } from '../../models/index.js';
import { recordSignIn } from '../../services/audit.js';
import { systemContext } from '../../services/context.js';
import { createSsoUser } from '../../services/users.js';

const router = express.Router();

const signInURL = `${FRONTEND_ORIGIN}/account/signin`;
const apiOrigin = IS_PROD ? `${FRONTEND_ORIGIN}${API_PATH}` : `http://localhost:${PORT}`;

const isOIDCConfigured =
  process.env.OIDC_ISSUER != null && process.env.OIDC_CLIENT_ID != null && process.env.OIDC_CLIENT_SECRET != null;

router.get('/oidc/enabled', (_req, res) => {
  res.json({ enabled: isOIDCConfigured });
});

if (isOIDCConfigured) {
  const config: ConfigParams = {
    authRequired: false,
    secret: SECRET_KEY,
    clientSecret: process.env.OIDC_CLIENT_SECRET,
    baseURL: `${apiOrigin}/users`,
    clientID: process.env.OIDC_CLIENT_ID,
    issuerBaseURL: process.env.OIDC_ISSUER,
    authorizationParams: {
      response_type: 'code',
      response_mode: 'query',
      scope: 'openid profile email',
    },
    routes: {
      login: false, // handled below
      callback: '/oidc/callback',
      postLogoutRedirect: FRONTEND_ORIGIN,
    },
  };

  // Runs on every /users request (mounted before the tsoa routes), as before.
  router.use(auth(config));

  router.get('/oidc/login', (_req, res) => {
    res.oidc.login({
      returnTo: `${apiOrigin}/users/oidc/afterCallback`,
      authorizationParams: { redirect_uri: `${apiOrigin}/users/oidc/callback` },
    });
  });

  router.get('/oidc/afterCallback', async (req, res) => {
    try {
      if (!req.oidc.isAuthenticated()) return res.redirect(signInURL);

      const oidcUser = req.oidc.user ?? {};
      const email = normalizeEmail(oidcUser.email);
      if (!email) {
        console.error('Email not provided by OIDC provider');
        return res.redirect(signInURL);
      }
      const username: string = oidcUser.name || oidcUser.nickname || email.split('@')[0] || 'oidc_user';

      const user =
        (await User.findOne({ where: { email } })) ??
        (await sequelize.transaction((t) => createSsoUser(systemContext('sso-sign-in', t, req), email, username)));
      if (!user.isActive || accessEnded(user)) {
        const reason = user.isActive ? 'access_ended' : 'inactive';
        await recordSignIn(req, 'auth.sign_in_failed', user, email, { method: 'sso', reason });
        return res.redirect(signInURL);
      }
      await recordSignIn(req, 'auth.sign_in', user, user.email, { method: 'sso' });

      // Redirect to the frontend callback page with token data
      const tokenParam = encodeURIComponent(JSON.stringify(issueToken(user)));
      return res.redirect(`${FRONTEND_ORIGIN}/account/sso-callback?token=${tokenParam}`);
    } catch (error) {
      console.error('OIDC authentication error:', error);
      return res.redirect(signInURL);
    }
  });
}

export default router;
