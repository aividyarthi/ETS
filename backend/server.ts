import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync } from 'fs';
import { randomUUID } from 'crypto';
import swaggerUi from 'swagger-ui-express';
import express, { Application } from 'express';
import cors from 'cors';
import RateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { RegisterRoutes } from './routes.js';
import { errorHandler } from './http/errors.js';
import { sequelize } from './db.js';
import { withoutNul } from './services/importFile.js';
import { FRONTEND_ORIGIN, IS_PROD, TRUST_PROXY, secretKeyProblem, trustProxyProblem } from './config/config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app: Application = express();

// number of reverse proxies in front (0 = none); decides which address req.ip reports
app.set('trust proxy', TRUST_PROXY);

// one id per request, on the response and on every audit event the request writes
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.setHeader('X-Request-Id', req.requestId);
  next();
});

// upgrade-insecure-requests breaks Swagger UI (/api-docs, the only HTML served here) on a plain-HTTP host;
// behind TLS its same-origin assets are https anyway.
app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));

// enable frontend access
const corsOptions = {
  origin: FRONTEND_ORIGIN,
  methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
};
app.use(cors(corsOptions));

// enable json middleware
// a NUL character in any text would fail the save with a 500, or be stored as a visible \0
// 1 MB: a long case with all its steps passes the default 100 KB
app.use(
  express.json({ limit: '1mb', reviver: (_key, value) => (typeof value === 'string' ? withoutNul(value) : value) })
);

// Express 5 leaves req.body undefined when no body was parsed (Express 4 used {}).
// Keep the Express 4 behavior so route handlers that destructure req.body keep working.
app.use((req, _res, next) => {
  req.body ??= {};
  next();
});

// enable rate limiter
const TOO_MANY = 'Too many requests from this IP, please try again after an hour';
const limiter = RateLimit({
  windowMs: 60 * 60 * 1000, // 1h
  max: 1000, // 1000 requests per hour
  message: TOO_MANY,
  skip: (req) => req.path === '/search',
});
app.use(limiter);

// Search asks at each pause in typing, so it has its own count: used up, the rest of the app still answers.
app.use('/search', RateLimit({ windowMs: 60 * 60 * 1000, limit: 3000, message: TOO_MANY }));

// shortcut: in-memory counter, one app instance only; use a shared store before running more than one.
const authLimiter = RateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: 'Too many failed attempts, try again in 15 minutes' },
});
app.use(['/users/signin', '/users/signup'], authLimiter);

// Avatars are public; download headers stop an uploaded HTML or SVG file from running on this origin.
app.use(
  '/uploads/avatars',
  express.static(path.join(__dirname, 'public/uploads/avatars'), {
    // helmet's same-origin CORP would block <img> loads from the frontend origin in the split dev setup
    setHeaders: (res) =>
      res.set({
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'attachment',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      }),
  })
);
// Attachments are served only by /attachments/download, which checks login and project access.
app.use('/uploads', (_req, res) => res.status(404).end());
app.use(express.static(path.join(__dirname, 'public')));

// Swagger UI
const swaggerPath = path.join(__dirname, 'public/swagger.json');
const swaggerDocument = JSON.parse(readFileSync(swaggerPath, 'utf8'));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

export { sequelize };

// "/users": OIDC's middleware must run ahead of the users routes; avatar is a multer upload router.
import oidcRoute from './routes/users/oidc.js';
import avatarRoute from './routes/users/avatar.js';
app.use('/users', oidcRoute);
app.use('/users', avatarRoute);

// "/mcp": personal keys instead of a login
import mcpRoute from './mcp/route.js';
app.use('/mcp', mcpRoute);

// Register TSOA-generated routes (TypeScript controllers)
RegisterRoutes(app);

// "/cases"
import casesImportRoute from './routes/cases/import.js';
app.use('/cases', casesImportRoute);

// "/attachments"
import attachmentsNewRoute from './routes/attachments/new.js';
app.use('/attachments', attachmentsNewRoute);

// "/runcaseattachments"
import runCaseAttachmentsNewRoute from './routes/runcaseattachments/new.js';
app.use('/runcaseattachments', runCaseAttachmentsNewRoute);

const keyProblem = secretKeyProblem(process.env.SECRET_KEY, IS_PROD) || trustProxyProblem(process.env.TRUST_PROXY);
if (keyProblem) {
  throw new Error(keyProblem);
}
if (!process.env.SECRET_KEY) {
  console.log(
    "[Warning]: Default key is used for token generation. Please set the environment variable 'SECRET_KEY'`."
  );
}

app.use(errorHandler);

// Export the app instead of starting the server
export default app;
