import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import { auditorProjectIds, isAuditor } from '../auth/access.js';
import { sequelize } from '../db.js';
import { HttpError } from '../http/errors.js';
import { Case, Folder, Member, Plan, Project, Run, type User } from '../models/index.js';
import { record, recordChanges, snapshot } from './audit.js';
import type { WriteContext } from './context.js';

export interface ProjectFields {
  name?: string | null;
  key?: string | null;
  detail?: string | null;
  isPublic?: boolean | null;
}

/** The start of the IDs of the project's items; archived projects have one too. */
export async function projectKeyOf(projectId: number, transaction?: Transaction): Promise<string> {
  const found = { attributes: ['key'], paranoid: false, rejectOnEmpty: true as const, transaction };
  return (await Project.findByPk(projectId, found)).key;
}

/** Public, owned and member projects; for an auditor its member projects, archived ones included. */
export async function visibleProjects(user: User): Promise<Project[]> {
  if (isAuditor(user)) return Project.findAll({ where: { id: await auditorProjectIds(user) }, paranoid: false });
  const userId = user.id;
  return Project.findAll({
    include: [{ model: Member, attributes: [], where: { userId }, required: false }],
    where: {
      [Op.or]: [{ isPublic: true }, { userId }, sequelize.where(sequelize.col('Members.userId'), userId)],
    },
  });
}

function projectKey(value: unknown): string {
  const key = typeof value === 'string' ? value.trim() : '';
  // checked before the capitals: 'ß' would become 'SS'
  if (!/^[a-z][a-z0-9]{1,2}$/i.test(key)) {
    throw new HttpError(400, { error: 'Project key must be 2-3 letters or digits, starting with a letter' });
  }
  return key.toUpperCase();
}

/** What the columns hold; without this the database refuses it with an unexplained 500. */
function checkLengths(body: ProjectFields): void {
  for (const field of ['name', 'detail'] as const) {
    if ((body[field]?.length ?? 0) > 255)
      throw new HttpError(400, { error: `Project ${field} must be at most 255 characters` });
  }
}

/** The unique index decides, so two people can't take a key at the same moment. */
async function keyIsFree<T>(key: string, write: Promise<T>): Promise<T> {
  try {
    return await write;
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw new HttpError(409, { error: `${key} is already used` });
    throw err;
  }
}

/** The key is part of the IDs people quote, so it stays once the project had a case, plan or run, deleted or not. */
export async function isKeyLocked(projectId: number, transaction?: Transaction): Promise<boolean> {
  const any = { where: { projectId }, attributes: ['id'], paranoid: false, transaction };
  const inProject = { model: Folder, where: { projectId }, attributes: [], paranoid: false };
  return Boolean(
    (await Plan.findOne(any)) ||
      (await Run.findOne(any)) ||
      (await Case.findOne({ include: [inProject], attributes: ['id'], paranoid: false, transaction }))
  );
}

// name and isPublic are cast: legacy passes a missing or null value through to the DB (500), not a 400
export async function createProject(ctx: WriteContext, userId: number, body: ProjectFields): Promise<Project> {
  checkLengths(body);
  const { name, detail, isPublic } = body;
  const key = projectKey(body.key);
  const project = await keyIsFree(
    key,
    Project.create(
      { name: name as string, key, detail: detail ?? null, isPublic: isPublic as boolean, userId },
      { transaction: ctx.transaction }
    )
  );
  const id = project.id;
  await record(ctx, {
    action: 'project.create',
    entityType: 'project',
    entityId: id,
    projectId: id,
    after: snapshot(project),
  });
  return project;
}

export async function updateProject(ctx: WriteContext, projectId: number, body: ProjectFields): Promise<Project> {
  const { transaction } = ctx;
  const project = await Project.findByPk(projectId, { transaction });
  if (!project) throw new HttpError(404, 'Project not found');
  checkLengths(body);
  const { name, detail, isPublic } = body;
  const key = body.key === undefined ? project.key : projectKey(body.key);
  if (key !== project.key) {
    // waits for a first case, plan or run that is still being saved: taking its number holds this row
    await project.reload({ transaction, lock: transaction.LOCK.UPDATE });
    if (await isKeyLocked(projectId, transaction))
      throw new HttpError(409, { error: "The key can't be changed once the project has cases, plans or runs" });
  }
  const before = snapshot(project);
  await keyIsFree(
    key,
    project.update({ name: name as string, key, detail, isPublic: isPublic as boolean }, { transaction })
  );
  const entry = { action: 'project.update', entityType: 'project', entityId: projectId, projectId };
  await recordChanges(ctx, entry, before, snapshot(project));
  return project;
}

/**
 * For writes that can run long after their access check (uploads, imports): refused when the project was archived
 * meanwhile. The lock makes an archive wait until this write ends. Call it before `record`: archive takes this row
 * first and the audit lock second.
 */
export async function assertNotArchived({ transaction }: WriteContext, projectId: number | null): Promise<void> {
  const project = projectId && (await Project.findByPk(projectId, { transaction, lock: transaction.LOCK.SHARE }));
  if (!project) throw new HttpError(403, { error: 'This project was archived.' });
}

const WRITE_LOCK = 727002;

/** One at a time per project: imports, an assistant's writes and folder deletes. Take it before any row lock. */
export async function lockProjectWrites(transaction: Transaction, projectId: number): Promise<void> {
  await sequelize.query('SELECT pg_advisory_xact_lock(:lock, :projectId)', {
    replacements: { lock: WRITE_LOCK, projectId },
    transaction,
  });
}

// Archived is soft-deleted (deletedAt set). Both functions lock the row, so clicking twice records one event.
// NO KEY: a plain FOR UPDATE also blocks writes that add rows pointing at the project, and can deadlock with an import.
export async function archiveProject(ctx: WriteContext, projectId: number): Promise<void> {
  const { transaction } = ctx;
  const project = await Project.findByPk(projectId, { transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
  if (!project) throw new HttpError(404, 'Project not found');
  // only the project is marked: everything under it is reached through the project's access check, which now fails
  await project.destroy({ transaction });
  const entry = { action: 'project.archive', entityType: 'project', entityId: projectId, projectId };
  await record(ctx, { ...entry, before: snapshot(project) });
}

export async function restoreProject(ctx: WriteContext, projectId: number): Promise<Project> {
  const { transaction } = ctx;
  const project = await Project.findByPk(projectId, {
    paranoid: false,
    transaction,
    lock: transaction.LOCK.NO_KEY_UPDATE,
  });
  if (!project) throw new HttpError(404, 'Project not found');
  if (!project.deletedAt) return project;
  await project.restore({ transaction });
  const entry = { action: 'project.restore', entityType: 'project', entityId: projectId, projectId };
  await record(ctx, { ...entry, after: snapshot(project) });
  return project;
}
