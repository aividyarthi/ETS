import { HttpError } from '../http/errors.js';
import { Comment, User } from '../models/index.js';
import type { WriteContext } from './context.js';

export const withUser = [{ model: User, attributes: ['id', 'username', 'email'] }];

export async function createComment(
  ctx: WriteContext,
  commentableType: string,
  commentableId: number,
  content: string
): Promise<Comment | null> {
  const { transaction } = ctx;
  const created = await Comment.create(
    { commentableType, commentableId, userId: ctx.actor.id, content },
    { transaction }
  );
  return Comment.findByPk(created.id, { include: withUser, transaction });
}

// Only the author may change or remove a comment.
async function ownComment(ctx: WriteContext, commentId: number): Promise<Comment> {
  const comment = await Comment.findByPk(commentId, { transaction: ctx.transaction });
  if (!comment) throw new HttpError(404, { error: 'Comment not found' });
  if (comment.userId !== ctx.actor.id) throw new HttpError(403, { error: 'Unauthorized' });
  return comment;
}

export async function updateComment(ctx: WriteContext, commentId: number, content: string): Promise<Comment | null> {
  const { transaction } = ctx;
  await (await ownComment(ctx, commentId)).update({ content }, { transaction });
  return Comment.findByPk(commentId, { include: withUser, transaction });
}

export async function deleteComment(ctx: WriteContext, commentId: number): Promise<void> {
  await (await ownComment(ctx, commentId)).destroy({ transaction: ctx.transaction });
}
