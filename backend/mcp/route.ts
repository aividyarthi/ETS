import { Router } from 'express';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { authenticateKey } from '../auth/apiKey.js';
import { BRAND } from '../config/brand.js';
import { FRONTEND_ORIGIN } from '../config/config.js';
import { HttpError, sendHttpError } from '../http/errors.js';
import { addCaseTools } from './caseTools.js';
import { addPlanTools } from './planTools.js';
import { addProjectTools } from './projectTools.js';
import type { Caller } from './tool.js';

function serverFor(caller: Caller): McpServer {
  const server = new McpServer(
    { name: BRAND.name, version: '1.0.0' },
    { capabilities: { tools: { listChanged: false } } }
  );
  addProjectTools(server, caller);
  addCaseTools(server, caller);
  addPlanTools(server, caller);
  return server;
}

const logError = (err: Error) => console.error('[mcp]', err);

/** The tools for AI assistants (Model Context Protocol). A personal key signs in here and nowhere else. */
const router = Router();
router.all('/', async (req, res) => {
  try {
    const origin = req.get('origin');
    // only browsers send one: a page on another site must not use the tools
    if (origin !== undefined && origin !== FRONTEND_ORIGIN) throw new HttpError(403, { error: 'Forbidden' });
    const user = await authenticateKey(req.get('authorization'));
    req.user = user;
    req.userId = user.id;
    req.viaApi = true;
    // the SDK would run all messages of a list, and the rate limit counts requests
    if (Array.isArray(req.body)) throw new HttpError(400, { error: 'Send one message per request.' });
    // stateless: a handler and a server per request, and no streams to keep open, as the tools never change
    const handler = createMcpHandler(() => serverFor({ req, user }), { onerror: logError, maxSubscriptions: 0 });
    await toNodeHandler(handler, { onerror: logError })(req, res, req.body);
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    sendHttpError(res, err);
  }
});

export default router;
