import { Op, UniqueConstraintError } from 'sequelize';
import { HttpError } from '../http/errors.js';
import { Case, CaseTag, Tags } from '../models/index.js';
import type { WriteContext } from './context.js';

const notUnique = () => new HttpError(409, { error: 'Tag name must be unique' });
const notFound = () => new HttpError(404, { error: 'Tag not found' });

export async function createTag(ctx: WriteContext, projectId: number, name: string): Promise<Tags> {
  const { transaction } = ctx;
  if (await Tags.findOne({ where: { name, projectId }, transaction })) throw notUnique();
  try {
    return await Tags.create({ name, projectId }, { transaction });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw notUnique();
    throw err;
  }
}

export async function updateTag(ctx: WriteContext, projectId: number, tagId: number, name: string): Promise<Tags> {
  const { transaction } = ctx;
  const sameName = await Tags.findOne({
    where: { name, projectId, id: { [Op.ne]: tagId } },
    attributes: ['id'],
    transaction,
  });
  if (sameName) throw notUnique();
  const [updated] = await Tags.update({ name }, { where: { id: tagId, projectId }, transaction });
  if (updated === 0) throw notFound();
  const tag = await Tags.findOne({ where: { id: tagId, projectId }, transaction });
  if (!tag) throw new HttpError(404, { error: 'Tag not found after update' });
  return tag;
}

export async function deleteTag(ctx: WriteContext, projectId: number, tagId: number): Promise<void> {
  const deleted = await Tags.destroy({ where: { id: tagId, projectId }, transaction: ctx.transaction });
  if (!deleted) throw notFound();
}

/** Makes the case's tags exactly tagIds; unknown tag IDs are skipped. */
export async function updateCaseTags(ctx: WriteContext, caseId: number, tagIds: number[]): Promise<void> {
  const { transaction } = ctx;
  if (!(await Case.findByPk(caseId, { transaction }))) throw new HttpError(404, { error: 'Case not found' });
  const current = (await CaseTag.findAll({ where: { caseId }, transaction })).map((ct) => ct.tagId);
  const toAdd = tagIds.filter((id) => !current.includes(id));
  const toRemove = current.filter((id) => !tagIds.includes(id));
  if (toAdd.length > 0) {
    const tags = await Tags.findAll({ where: { id: toAdd }, transaction });
    await CaseTag.bulkCreate(
      tags.map((tag) => ({ caseId, tagId: tag.id })),
      { transaction }
    );
  }
  if (toRemove.length > 0) await CaseTag.destroy({ where: { caseId, tagId: toRemove }, transaction });
}
