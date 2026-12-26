import type express from 'express';
import {
  Body,
  Controller,
  Delete,
  Get,
  Path,
  Post,
  Put,
  Query,
  Request,
  Route,
  Security,
  SuccessResponse,
  Tags,
} from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import { Tags as TagModel } from '../models/index.js';
import type { Id } from '../http/types.js';
import { inWrite } from '../services/context.js';
import { tagStats, type TagStats } from '../services/stats.js';
import * as service from '../services/tags.js';

/** A row of the tags table. */
interface Tag {
  id: number;
  name: string;
  projectId: number;
  createdAt: Date;
  updatedAt: Date;
}

interface TagBody {
  name?: string | null;
}

const INTERNAL = { error: 'Internal server error' };
const badRequest = (error: string) => new HttpError(400, { error });

function trimmedName(name: string) {
  const trimmed = name.trim();
  if (trimmed.length < 3 || trimmed.length > 20) throw badRequest('name must be between 3 and 20 characters long');
  return trimmed;
}

@Route('tags')
@Tags('tags')
export class TagsController extends Controller {
  @Get()
  @Security('jwt', ['visible:projectId'])
  public async listTags(@Query() projectId?: Id): Promise<Tag[]> {
    return guard(INTERNAL, async () => {
      if (projectId === undefined) throw badRequest('projectId is required');
      return TagModel.findAll({ where: { projectId }, order: [['name', 'ASC']] });
    });
  }

  /** How many live cases carry each tag of the project. */
  @Get('stats')
  @Security('jwt', ['visible:projectId'])
  public async tagStats(@Query() projectId: Id): Promise<TagStats[]> {
    return guard(INTERNAL, () => tagStats(projectId));
  }

  @Get('{tagId}')
  @Security('jwt', ['visible:projectId'])
  public async getTag(@Path() tagId: Id, @Query() projectId?: Id): Promise<Tag> {
    return guard(INTERNAL, async () => {
      if (projectId === undefined) throw badRequest('tagId and projectId are required');
      const tag = await TagModel.findOne({ where: { projectId, id: tagId } });
      if (!tag) throw new HttpError(404, { error: 'Tag not found' });
      return tag;
    });
  }

  @Post()
  @SuccessResponse(201, 'Created')
  @Security('jwt', ['developer:projectId'])
  public async createTag(
    @Request() req: express.Request,
    @Body() body: TagBody,
    @Query() projectId?: Id
  ): Promise<Tag> {
    return guard(INTERNAL, async () => {
      if (!body.name || projectId === undefined) throw badRequest('name and projectId are required');
      const name = trimmedName(body.name);
      return inWrite(req, (ctx) => service.createTag(ctx, projectId, name));
    });
  }

  @Put('{tagId}')
  @Security('jwt', ['developer:projectId'])
  public async updateTag(
    @Request() req: express.Request,
    @Path() tagId: Id,
    @Body() body: TagBody,
    @Query() projectId?: Id
  ): Promise<Tag> {
    return guard(INTERNAL, async () => {
      if (projectId === undefined) throw badRequest('tagId and projectId are required');
      if (!body.name) throw badRequest('name is required');
      const name = trimmedName(body.name);
      return inWrite(req, (ctx) => service.updateTag(ctx, projectId, tagId, name));
    });
  }

  @Delete('{tagId}')
  @Security('jwt', ['developer:projectId'])
  public async deleteTag(@Request() req: express.Request, @Path() tagId: Id, @Query() projectId?: Id): Promise<void> {
    return guard(INTERNAL, async () => {
      if (projectId === undefined) throw badRequest('tagId and projectId are required');
      await inWrite(req, (ctx) => service.deleteTag(ctx, projectId, tagId));
    });
  }
}
