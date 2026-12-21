import { HttpError } from '../http/errors.js';
import { Comment, RunCaseStep, User } from '../models/index.js';
import { record } from './audit.js';
import type { WriteContext } from './context.js';
import { runCaseProjectId } from './runCases.js';

// Comments exist only on run cases and their steps, so their events are recorded on the run case.
async function commentEvent(ctx: WriteContext, action: string, c: Comment, before: string | null, after: string | null) {
  const step =
    c.commentableType === 'RunCaseStep'
      ? await RunCaseStep.findByPk(c.commentableId, { paranoid: false, transaction: ctx.transaction })
      : null;
  const runCaseId = step ? step.runCaseId : c.commentableId;
  const on = step ? { commentId: c.id, stepId: step.stepId } : { commentId: c.id };
  await record(ctx, {
    action, entityType: 'run_case', entityId: runCaseId, projectId: await runCaseProjectId(ctx, runCaseId),
    before: before === null ? null : { ...on, content: before },
    after: after === null ? null : { ...on, content: after },
  });
}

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
  await commentEvent(ctx, 'comment.create', created, null, content);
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
  const comment = await ownComment(ctx, commentId);
  const before = comment.content;
  await comment.update({ content }, { transaction });
  if (before !== comment.content) await commentEvent(ctx, 'comment.update', comment, before, comment.content);
  return Comment.findByPk(commentId, { include: withUser, transaction });
}

export async function deleteComment(ctx: WriteContext, commentId: number): Promise<void> {
  const comment = await ownComment(ctx, commentId);
  await comment.destroy({ transaction: ctx.transaction });
  await commentEvent(ctx, 'comment.delete', comment, comment.content, null);
}
