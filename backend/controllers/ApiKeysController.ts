import type express from 'express';
import {
  Body,
  Controller,
  Delete,
  Get,
  Path,
  Post,
  Request,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import type { ApiKey, User } from '../models/index.js';
import { isAuditor } from '../auth/access.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/apiKeys.js';

/** A personal key as its owner sees it: never the key itself, nor its hash. */
interface ApiKeyRow {
  id: number;
  name: string;
  prefix: string;
  expiresAt: Date;
  lastUsedAt: Date | null;
  createdAt: Date;
}

interface ApiKeyBody {
  name?: unknown;
  /** 30, 90 (the default) or 365. */
  days?: unknown;
}

const INTERNAL = { error: 'Internal server error' };
const MAX_NAME = 100;
const badRequest = (error: string) => new HttpError(400, { error });

const publicKey = ({ id, name, prefix, expiresAt, lastUsedAt, createdAt }: ApiKey): ApiKeyRow => ({
  id,
  name,
  prefix,
  expiresAt,
  lastUsedAt,
  createdAt,
});

function owner(req: express.Request): User {
  const user = req.user as User;
  if (isAuditor(user)) throw new HttpError(403, { error: 'Forbidden' });
  return user;
}

/** The caller's own keys, for an assistant to work as them. */
@Route('api-keys')
@Tags('api-keys')
export class ApiKeysController extends Controller {
  @Get()
  @Security('jwt')
  public async listKeys(@Request() req: express.Request): Promise<ApiKeyRow[]> {
    return guard(INTERNAL, async () => (await service.listApiKeys(owner(req))).map(publicKey));
  }

  /** The only answer that holds the full key. */
  @Post()
  @SuccessResponse(201, 'Created')
  @Security('jwt')
  public async createKey(
    @Request() req: express.Request,
    @Body() body: ApiKeyBody
  ): Promise<ApiKeyRow & { key: string }> {
    return guard(INTERNAL, async () => {
      const user = owner(req);
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const { days = 90 } = body;
      if (!name || name.length > MAX_NAME) throw badRequest(`name must be between 1 and ${MAX_NAME} characters long`);
      if (!service.KEY_DAYS.includes(days as number)) throw badRequest('days must be 30, 90 or 365');
      const { row, key } = await inWrite(req, (ctx) => service.createApiKey(ctx, user, name, days as number));
      return { ...publicKey(row), key };
    });
  }

  @Delete('{id}')
  @Security('jwt')
  public async revokeKey(@Request() req: express.Request, @Path() id: Id): Promise<void> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.revokeApiKey(ctx, owner(req).id, id)));
  }
}
