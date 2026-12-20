import type express from 'express';
import { Body, Controller, Delete, Get, Path, Post, Put, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Comment, User } from '../models/index.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/comments.js';

interface CommentBody {
  content?: string | null;
}

const INTERNAL = 'Internal Server Error';

@Route('comments')
@Tags('comments')
export class CommentsController extends Controller {
  @Get()
  @Security('jwt', ['visible:commentable'])
  public async listComments(@Query() commentableType?: string, @Query() commentableId?: Id): Promise<object[]> {
    return guard(INTERNAL, async () => {
      if (!commentableType || commentableId === undefined) {
        throw new HttpError(400, { error: 'commentableType and commentableId are required' });
      }
      return Comment.findAll({
        where: { commentableType, commentableId },
        include: [{ model: User, attributes: ['id', 'username', 'email'] }],
        order: [['createdAt', 'ASC']],
      });
    });
  }

  @Post()
  @Security('jwt', ['reporter:commentable'])
  public async createComment(
    @Request() req: express.Request,
    @Body() body: CommentBody,
    @Query() commentableType?: string,
    @Query() commentableId?: Id
  ): Promise<object | null> {
    return guard(INTERNAL, async () => {
      const { content } = body;
      if (!commentableType || commentableId === undefined || !content) {
        throw new HttpError(400, { error: 'commentableType, commentableId, and content are required' });
      }
      return inWrite(req, (ctx) => service.createComment(ctx, commentableType, commentableId, content));
    });
  }

  @Put('{commentId}')
  @Security('jwt')
  public async updateComment(
    @Request() req: express.Request,
    @Path() commentId: Id,
    @Body() body: CommentBody
  ): Promise<object | null> {
    return guard(INTERNAL, async () => {
      const { content } = body;
      if (!content) throw new HttpError(400, { error: 'id and content are required' });
      return inWrite(req, (ctx) => service.updateComment(ctx, commentId, content));
    });
  }

  @Delete('{commentId}')
  @Security('jwt')
  public async deleteComment(@Request() req: express.Request, @Path() commentId: Id): Promise<{ success: true }> {
    return guard(INTERNAL, async () => {
      await inWrite(req, (ctx) => service.deleteComment(ctx, commentId));
      return { success: true };
    });
  }
}
