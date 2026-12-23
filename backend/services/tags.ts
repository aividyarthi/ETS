import { Op, UniqueConstraintError } from 'sequelize';
import { HttpError } from '../http/errors.js';
import { Case, CaseTag, Tags } from '../models/index.js';
import { canonicalJson, record, recordChanges, snapshot } from './audit.js';
import { folderProjectId, touchCase } from './cases.js';
import type { WriteContext } from './context.js';

const notUnique = () => new HttpError(409, { error: 'Tag name must be unique' });
const notFound = () => new HttpError(404, { error: 'Tag not found' });

export async function createTag(ctx: WriteContext, projectId: number, name: string): Promise<Tags> {
  const { transaction } = ctx;
  if (await Tags.findOne({ where: { name, projectId }, transaction })) throw notUnique();
  let tag: Tags;
  try {
    tag = await Tags.create({ name, projectId }, { transaction });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw notUnique();
    throw err;
  }
  await record(ctx, { action: 'tag.create', entityType: 'tag', entityId: tag.id, projectId, after: snapshot(tag) });
  return tag;
}

export async function updateTag(ctx: WriteContext, projectId: number, tagId: number, name: string): Promise<Tags> {
  const { transaction } = ctx;
  const sameName = await Tags.findOne({
    where: { name, projectId, id: { [Op.ne]: tagId } },
    attributes: ['id'],
    transaction,
  });
  if (sameName) throw notUnique();
  const old = await Tags.findOne({ where: { id: tagId, projectId }, transaction });
  const [updated] = await Tags.update({ name }, { where: { id: tagId, projectId }, transaction });
  if (updated === 0) throw notFound();
  const tag = await Tags.findOne({ where: { id: tagId, projectId }, transaction });
  if (!tag) throw new HttpError(404, { error: 'Tag not found after update' });
  const entry = { action: 'tag.update', entityType: 'tag', entityId: tagId, projectId };
  await recordChanges(ctx, entry, snapshot(old as Tags), snapshot(tag));
  return tag;
}

export async function deleteTag(ctx: WriteContext, projectId: number, tagId: number): Promise<void> {
  const { transaction } = ctx;
  // locked first: cases being saved with this tag must be on the list below
  const tag = await Tags.findOne({ where: { id: tagId, projectId }, lock: transaction.LOCK.UPDATE, transaction });
  if (!tag) throw notFound();
  // the database drops the tag's caseTags rows with it; the event keeps which cases lost it
  const caseIds = (await CaseTag.findAll({ where: { tagId }, order: [['caseId', 'ASC']], transaction })).map((ct) => ct.caseId);
  await tag.destroy({ transaction });
  const entry = { action: 'tag.delete', entityType: 'tag', entityId: tagId, projectId };
  await record(ctx, { ...entry, before: { ...snapshot(tag), caseIds } });
}

/** The tag with this name; without one, the one that differs only in case. */
export const tagNamed = (tags: Tags[], name: string): Tags | undefined =>
  tags.find((t) => t.name === name.trim()) ??
  tags.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());

const tagList = async (ctx: WriteContext, caseId: number) => {
  const tagIds = (await CaseTag.findAll({ where: { caseId }, transaction: ctx.transaction })).map((ct) => ct.tagId);
  const tags = await Tags.findAll({ where: { id: tagIds }, attributes: ['id', 'name'], order: [['id', 'ASC']], transaction: ctx.transaction });
  return tags.map(({ id, name }) => ({ id, name }));
};

/** Makes the case's tags exactly tagIds; unknown tag IDs and other projects' tags are skipped. */
export async function updateCaseTags(ctx: WriteContext, caseId: number, tagIds: number[]): Promise<void> {
  const { transaction } = ctx;
  if (tagIds.length > 5) throw new HttpError(400, { error: 'Maximum of 5 tags allowed' });
  const testcase = await Case.findByPk(caseId, { transaction });
  if (!testcase) throw new HttpError(404, { error: 'Case not found' });
  const before = await tagList(ctx, caseId);
  const projectId = await folderProjectId(ctx, testcase.folderId);
  const current = (await CaseTag.findAll({ where: { caseId }, transaction })).map((ct) => ct.tagId);
  const toAdd = tagIds.filter((id) => !current.includes(id));
  const toRemove = current.filter((id) => !tagIds.includes(id));
  if (toAdd.length > 0) {
    const tags = await Tags.findAll({ where: { id: toAdd, projectId: projectId as number }, transaction });
    await CaseTag.bulkCreate(
      tags.map((tag) => ({ caseId, tagId: tag.id })),
      { transaction }
    );
  }
  if (toRemove.length > 0) await CaseTag.destroy({ where: { caseId, tagId: toRemove }, transaction });
  const after = await tagList(ctx, caseId);
  if (canonicalJson(before) !== canonicalJson(after)) {
    const entry = { action: 'case.tags_update', entityType: 'case', entityId: caseId, projectId };
    await record(ctx, { ...entry, before: { tags: before }, after: { tags: after } });
    await touchCase(ctx, caseId);
  }
}
