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
import type { Id } from '../http/types.js';
import { Folder } from '../models/index.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/folders.js';

/** A row of the folders table. */
export interface FolderRow {
  id: number;
  name: string;
  detail: string | null;
  parentFolderId: number | null;
  projectId: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface CreateFolderBody {
  name?: string | null;
  detail?: string | null;
  parentFolderId?: Id | null;
}

type UpdateFolderBody = CreateFolderBody;

interface CloneFolderBody {
  targetFolderId?: Id | null;
}

const INTERNAL = 'Internal Server Error';

@Route('folders')
@Tags('folders')
export class FoldersController extends Controller {
  @Get()
  @Security('jwt', ['visible:projectId'])
  public async listFolders(@Query() projectId?: Id): Promise<FolderRow[]> {
    return guard(INTERNAL, async () => {
      if (projectId === undefined) throw new HttpError(400, { error: 'projectId is required' });
      return Folder.findAll({ where: { projectId }, order: [['id', 'ASC']] });
    });
  }

  @Post()
  @Security('jwt', ['developer:projectId'])
  public async createFolder(
    @Request() req: express.Request,
    @Body() body: CreateFolderBody,
    @Query() projectId?: Id
  ): Promise<FolderRow> {
    return guard({ error: 'Internal server error' }, async () => {
      const { name, detail, parentFolderId } = body;
      if (!name || projectId === undefined) throw new HttpError(400, { error: 'Name and projectId are required' });
      return inWrite(req, (ctx) => service.createFolder(ctx, projectId, name, detail, parentFolderId));
    });
  }

  @Put('{folderId}')
  @Security('jwt', ['developer:folderId'])
  public async updateFolder(
    @Request() req: express.Request,
    @Path() folderId: Id,
    @Body() body: UpdateFolderBody
  ): Promise<FolderRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updateFolder(ctx, folderId, body)));
  }

  @Delete('{folderId}')
  @Security('jwt', ['developer:folderId'])
  public async deleteFolder(@Request() req: express.Request, @Path() folderId: Id): Promise<void> {
    return guard(INTERNAL, async () => {
      await inWrite(req, (ctx) => service.deleteFolder(ctx, folderId));
    });
  }

  @Post('{folderId}/clone')
  @SuccessResponse(201, 'Created')
  @Security('jwt', ['developer:folderId'])
  public async cloneFolder(
    @Request() req: express.Request,
    @Path() folderId: Id,
    @Body() body: CloneFolderBody
  ): Promise<{ message: string }> {
    return guard(INTERNAL, async () => {
      await inWrite(req, (ctx) => service.cloneFolder(ctx, folderId, body.targetFolderId));
      return { message: 'Folder cloned successfully' };
    });
  }
}
