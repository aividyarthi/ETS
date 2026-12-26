import { HttpError } from '../http/errors.js';
import { Case, Folder } from '../models/index.js';
import { copyFolderCases } from './cases.js';
import { record, recordChanges, recordTogether, snapshot } from './audit.js';
import type { WriteContext } from './context.js';
import { lockProjectWrites } from './projects.js';

/** The roots plus every descendant folder, each once; a cycle in parentFolderId cannot loop. */
export function descendantFolderIds(
  folders: { id: number; parentFolderId: number | null }[],
  rootIds: number[]
): number[] {
  const seen = new Set<number>(rootIds);
  const queue = [...seen];
  while (queue.length > 0) {
    const parent = queue.shift();
    for (const f of folders) {
      if (f.parentFolderId === parent && !seen.has(f.id)) {
        seen.add(f.id);
        queue.push(f.id);
      }
    }
  }
  return [...seen];
}

/** The project's folders by id, each with its own live case count. */
export async function listFoldersWithCounts(projectId: number) {
  const folders = await Folder.findAll({ where: { projectId }, order: [['id', 'ASC']] });
  const counts = (await Case.count({
    where: { folderId: folders.map((f) => f.id) },
    group: ['folderId'],
  })) as unknown as { folderId: number; count: number }[];
  const byFolder = new Map(counts.map((c) => [c.folderId, Number(c.count)]));
  return folders.map((f) => ({ ...f.get({ plain: true }), caseCount: byFolder.get(f.id) ?? 0 }));
}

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
  const folder = await Folder.create(
    { name, detail: detail ?? null, projectId, parentFolderId: parentFolderId ?? null },
    { transaction: ctx.transaction }
  );
  const entry = { action: 'folder.create', entityType: 'folder', entityId: folder.id, projectId };
  await record(ctx, { ...entry, after: snapshot(folder) });
  return folder;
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
  if (parentFolderId) {
    const where = { projectId: folder.projectId };
    const folders = await Folder.findAll({ where, attributes: ['id', 'parentFolderId'], transaction });
    if (descendantFolderIds(folders, [folderId]).includes(parentFolderId))
      throw new HttpError(400, 'A folder cannot be inside itself');
  }
  const before = snapshot(folder);
  // name is cast: legacy passes a missing or null name through to the DB (500), not a 400
  await folder.update({ name: name as string, detail, parentFolderId }, { transaction });
  const entry = { action: 'folder.update', entityType: 'folder', entityId: folderId, projectId: folder.projectId };
  await recordChanges(ctx, entry, before, snapshot(folder));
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
  // or an import could add cases and folders that the lists below miss
  await lockProjectWrites(transaction, folder.projectId);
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
  const order: [string, string][] = [['id', 'ASC']];
  const folders = await Folder.findAll({ where: { id: folderIds }, order, transaction });
  const cases = await Case.findAll({ where: { folderId: folderIds }, order, transaction });
  const caseIds = cases.map((c) => c.id);
  await Case.destroy({ where: { id: caseIds }, transaction });
  await Folder.destroy({ where: { id: folderIds }, transaction });
  const { projectId } = folder;
  for (const f of folders) {
    await record(ctx, {
      action: 'folder.delete',
      entityType: 'folder',
      entityId: f.id,
      projectId,
      before: snapshot(f),
    });
  }
  for (const c of cases) {
    const entry = { action: 'case.delete', entityType: 'case', entityId: c.id, projectId };
    await record(ctx, { ...entry, before: snapshot(c), after: { reason: 'folder deleted' } });
  }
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
  const entry = { action: 'folder.clone', entityType: 'folder', entityId: copy.id, projectId: copy.projectId };
  await record(ctx, { ...entry, after: { ...snapshot(copy), sourceFolderId: source.id } });
  await copyFolderCases(ctx, source.id, copy.id, copy.projectId);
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
  // held: the folder's event comes before its cases' numbers, see takeNumbers
  await recordTogether(ctx, (held) => cloneFolderRecursive(held, source, target, new Set()));
}
