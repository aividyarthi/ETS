import { HttpError } from '../http/errors.js';
import { Case, Folder } from '../models/index.js';
import { copyFolderCases } from './cases.js';
import type { WriteContext } from './context.js';

// the parent must be in the folder's own project (PR #3), or clone and delete reach into the other project
async function checkParent(ctx: WriteContext, parentFolderId: number | null | undefined, projectId: number) {
  const parent = parentFolderId ? await Folder.findByPk(parentFolderId, { transaction: ctx.transaction }) : null;
  if (parentFolderId && parent?.projectId !== projectId) throw new HttpError(404, 'Parent folder not found');
}

export async function createFolder(
  ctx: WriteContext,
  projectId: number,
  name: string,
  detail: string | null | undefined,
  parentFolderId: number | null | undefined
): Promise<Folder> {
  await checkParent(ctx, parentFolderId, projectId);
  return Folder.create(
    { name, detail: detail ?? null, projectId, parentFolderId: parentFolderId ?? null },
    { transaction: ctx.transaction }
  );
}

export async function updateFolder(
  ctx: WriteContext,
  folderId: number,
  body: { name?: string | null; detail?: string | null; parentFolderId?: number | null }
): Promise<Folder> {
  const { transaction } = ctx;
  const folder = await Folder.findByPk(folderId, { transaction });
  if (!folder) throw new HttpError(404, 'Folder not found');
  const { name, detail, parentFolderId } = body;
  await checkParent(ctx, parentFolderId, folder.projectId);
  // name is cast: legacy passes a missing or null name through to the DB (500), not a 400
  await folder.update({ name: name as string, detail, parentFolderId }, { transaction });
  return folder;
}

/** Marks the folder, every descendant folder and their cases (cases are reachable across folders); returns the marked ids. */
export async function deleteFolder(
  ctx: WriteContext,
  folderId: number
): Promise<{ folderIds: number[]; caseIds: number[] }> {
  const { transaction } = ctx;
  const folder = await Folder.findByPk(folderId, { transaction });
  if (!folder) throw new HttpError(404, 'Folder not found');
  const folderIds = [folder.id];
  for (let level = [folder.id]; level.length; ) {
    const children = await Folder.findAll({
      attributes: ['id'],
      where: { parentFolderId: level, projectId: folder.projectId },
      transaction,
    });
    level = children.map((c) => c.id).filter((id) => !folderIds.includes(id));
    folderIds.push(...level);
  }
  const caseIds = (await Case.findAll({ attributes: ['id'], where: { folderId: folderIds }, transaction })).map((c) => c.id);
  await Case.destroy({ where: { id: caseIds }, transaction });
  await Folder.destroy({ where: { id: folderIds }, transaction });
  return { folderIds, caseIds };
}

// `created` holds the folders this clone made: on one transaction they are visible, so cloning a folder into itself
// or into a descendant would otherwise walk into its own copies for ever. The legacy code read outside the
// transaction and never saw them; skipping them gives the same tree.
async function cloneFolderRecursive(
  ctx: WriteContext,
  source: Folder,
  target: Folder,
  created: Set<number>
): Promise<void> {
  const { transaction } = ctx;
  const copy = await Folder.create(
    { name: source.name, detail: source.detail, parentFolderId: target.id, projectId: target.projectId },
    { transaction }
  );
  created.add(copy.id);
  await copyFolderCases(ctx, source.id, copy.id);
  // projectId: a child left in another project by the old POST hole is not copied
  const children = await Folder.findAll({
    where: { parentFolderId: source.id, projectId: source.projectId },
    transaction,
  });
  for (const child of children) {
    if (!created.has(child.id)) await cloneFolderRecursive(ctx, child, copy, created);
  }
}

export async function cloneFolder(
  ctx: WriteContext,
  folderId: number,
  targetFolderId: number | null | undefined
): Promise<void> {
  const { transaction } = ctx;
  const source = await Folder.findByPk(folderId, { transaction });
  const target = targetFolderId ? await Folder.findByPk(targetFolderId, { transaction }) : null;
  if (!source || !target || target.projectId !== source.projectId) {
    throw new HttpError(404, 'Folder or target folder not found');
  }
  await cloneFolderRecursive(ctx, source, target, new Set());
}
