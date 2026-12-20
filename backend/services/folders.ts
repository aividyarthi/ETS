import { HttpError } from '../http/errors.js';
import { Case, CaseStep, Folder, Step } from '../models/index.js';
import type { WriteContext } from './context.js';

type CaseWithSteps = Case & { Steps?: (Step & { CaseStep: { stepNo: number } })[] };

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

export async function deleteFolder(ctx: WriteContext, folderId: number): Promise<void> {
  const { transaction } = ctx;
  const folder = await Folder.findByPk(folderId, { transaction });
  if (!folder) throw new HttpError(404, 'Folder not found');
  await folder.destroy({ transaction });
}

async function cloneCasesAndSteps(ctx: WriteContext, folderId: number, targetFolderId: number): Promise<void> {
  const { transaction } = ctx;
  const cases = (await Case.findAll({
    where: { folderId },
    include: [{ model: Step, through: { attributes: ['stepNo'] } }],
    transaction,
  })) as CaseWithSteps[];

  for (const source of cases) {
    const { Steps, ...fields } = source.get({ plain: true }) as CaseWithSteps;
    const newCase = await Case.create(
      { ...fields, id: undefined, createdAt: undefined, updatedAt: undefined, folderId: targetFolderId },
      { transaction }
    );
    if (!Steps?.length) continue;
    const newSteps = await Step.bulkCreate(
      Steps.map((s) => ({ step: s.step, result: s.result })),
      { transaction }
    );
    await CaseStep.bulkCreate(
      newSteps.map((step, i) => ({ caseId: newCase.id, stepId: step.id, stepNo: Steps[i].CaseStep.stepNo })),
      { transaction }
    );
  }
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
  await cloneCasesAndSteps(ctx, source.id, copy.id);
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
