import { HttpError } from '../http/errors.js';
import { Case, Tags } from '../models/index.js';
import { recordTogether } from './audit.js';
import { lockForImport, projectFolders, templateFor } from './caseImport.js';
import { importCases } from './cases.js';
import type { WriteContext } from './context.js';
import { createFolder } from './folders.js';
import { cleanText } from './importFile.js';
import { DEFAULT_CHOICES, problems } from './importRows.js';
import { assertNotArchived } from './projects.js';
import { createTag, tagNamed } from './tags.js';

/** On every case an assistant wrote or changed, until a person has reviewed it. */
export const DRAFT_TAG = 'ai-draft';
const MAX_EXTRA_TAGS = 4; // a case has 5 at most

export interface Draft {
  title: string;
  /** Names from the project's root, separated by slashes. */
  folder: string;
  /** Where in the spec the case comes from. */
  source: string;
  description?: string;
  preConditions?: string;
  /** Steps, or one expected result. */
  steps?: { step: string; expectedResult: string }[];
  expectedResult?: string;
  priority?: number;
  type?: number;
  automationStatus?: number;
  tags?: string[];
}

const splitPath = (folder: string) =>
  folder
    .split('/')
    .map((name) => name.trim())
    .filter(Boolean);

const cleanSteps = (steps: Draft['steps'] = []) =>
  steps.map((s) => ({ step: cleanText(s.step), result: cleanText(s.expectedResult) }));

const stepProblems = (steps: { step: string; result: string }[]) =>
  steps.flatMap((s, i) => (s.step || s.result ? [] : [`Step ${i + 1} is empty`]));

/** The project's tags with these names, `ai-draft` left out, and what is wrong with the names. */
function extraTags(projectTags: Tags[], names: string[] = []) {
  const found = new Map<number, Tags>();
  const wrong: string[] = [];
  for (const name of names) {
    const tag = tagNamed(projectTags, name);
    if ((tag?.name ?? name.trim().toLowerCase()) === DRAFT_TAG) continue;
    if (tag) found.set(tag.id, tag);
    else wrong.push(`This project has no tag "${name}"`);
  }
  if (found.size > MAX_EXTRA_TAGS) wrong.push(`More than ${MAX_EXTRA_TAGS} tags besides ${DRAFT_TAG}`);
  return { tags: [...found.values()], wrong };
}

/** The project's tags, oldest first; none of them can be deleted before this write ends. */
const tagsToUse = ({ transaction }: WriteContext, projectId: number) =>
  Tags.findAll({ where: { projectId }, order: [['id', 'ASC']], lock: transaction.LOCK.KEY_SHARE, transaction });

/** The project's `ai-draft` tag, made when it isn't there: a person may have renamed or deleted it. */
const draftTag = async (ctx: WriteContext, projectId: number, projectTags: Tags[]) =>
  projectTags.find((t) => t.name === DRAFT_TAG) ?? (await createTag(ctx, projectId, DRAFT_TAG));

/** Creates the cases, with the folders that are missing, or refuses them all and says what is wrong with each. */
export async function createDrafts(
  ctx: WriteContext,
  projectId: number,
  drafts: Draft[]
): Promise<{ id: number; title: string; folder: string }[]> {
  await assertNotArchived(ctx, projectId);
  // of two calls at once the second must see the first one's cases
  await lockForImport(ctx.transaction, projectId, []);
  return recordTogether(ctx, (held) => create(held, projectId, drafts));
}

async function create(ctx: WriteContext, projectId: number, drafts: Draft[]) {
  const { transaction } = ctx;
  const { pathOf } = await projectFolders(projectId, transaction);
  // by the joined path, as assistants read it: a folder's own name may have a slash in it
  const folders = new Map<string, { id: number; path: string }>();
  for (const [folderId, names] of pathOf) {
    if (names.some((name) => splitPath(name).length === 0)) continue; // a name of slashes only can't be written in a path
    const path = names.join('/');
    const key = splitPath(path).join('/');
    if (!folders.has(key)) folders.set(key, { id: folderId, path }); // of two with one path, the oldest
  }
  const projectTags = await tagsToUse(ctx, projectId);

  const cases = drafts.map((d) => {
    const names = splitPath(d.folder);
    const steps = cleanSteps(d.steps);
    const source = d.source.replace(/\s+/g, ' ').trim();
    const description = cleanText(d.description ?? '');
    return {
      title: cleanText(d.title),
      names,
      folder: names.join('/'),
      source,
      steps,
      expectedResult: cleanText(d.expectedResult ?? ''),
      description: `${description && `${description}\n`}Source: ${source}`,
      extra: extraTags(projectTags, d.tags),
      draft: d,
    };
  });

  const targets = cases.flatMap((c) => folders.get(c.folder)?.id ?? []);
  const there = new Map<string, number>();
  for (const c of await Case.findAll({
    where: { folderId: [...new Set(targets)] },
    attributes: ['id', 'title', 'folderId'],
    order: [['id', 'DESC']], // so the oldest wins
    transaction,
  })) {
    there.set(`${c.folderId}/${cleanText(c.title)}`, c.id);
  }

  const firstOf = new Map<string, number>();
  const wrong = cases.flatMap((c, i) => {
    const existing = there.get(`${folders.get(c.folder)?.id}/${c.title}`);
    const place = JSON.stringify([c.folder, c.title]);
    const first = firstOf.get(place);
    if (first === undefined) firstOf.set(place, i);
    const found = [
      ...problems({ key: null, folder: c.names, fields: { title: c.title } }),
      ...(c.folder ? [] : ['Folder is empty']),
      ...(c.source ? [] : ['Source is empty']),
      ...(c.steps.length && c.expectedResult ? ['Give steps or expectedResult, not both'] : []),
      ...(c.steps.length || c.expectedResult ? [] : ['Give steps or an expectedResult']),
      ...stepProblems(c.steps),
      ...c.extra.wrong,
      ...(existing ? [`This title is already in the folder "${c.folder}": case ${existing}`] : []),
      ...(first !== undefined && c.title ? [`Same title and folder as case ${first + 1}`] : []),
    ];
    const name = c.title.length > 60 ? `${c.title.slice(0, 60)}…` : c.title;
    return found.length > 0 ? [`Case ${i + 1}${name && ` "${name}"`}: ${found.join('. ')}`] : [];
  });
  if (wrong.length > 0) {
    throw new HttpError(400, ['Nothing was saved. Fix these and send the whole call again:', ...wrong].join('\n'));
  }

  const aiDraft = await draftTag(ctx, projectId, projectTags);
  const folderFor = async (names: string[]): Promise<{ id: number; path: string }> => {
    const key = names.join('/');
    const known = folders.get(key);
    if (known) return known;
    const parent = names.length > 1 ? await folderFor(names.slice(0, -1)) : null;
    const name = names[names.length - 1];
    const { id } = await createFolder(ctx, projectId, name, null, parent && parent.id);
    const folder = { id, path: parent ? `${parent.path}/${name}` : name };
    folders.set(key, folder);
    return folder;
  };
  const rows = [];
  for (const c of cases) {
    const { priority, type, automationStatus, preConditions } = c.draft;
    rows.push({
      folderId: (await folderFor(c.names)).id,
      fields: {
        title: c.title,
        state: 0,
        priority: priority ?? DEFAULT_CHOICES.priority,
        type: type ?? DEFAULT_CHOICES.type,
        automationStatus: automationStatus ?? DEFAULT_CHOICES.automationStatus,
        description: c.description,
        template: templateFor(c.steps),
        preConditions: cleanText(preConditions ?? ''),
        expectedResults: c.expectedResult,
      },
      steps: c.steps,
      tags: [aiDraft, ...c.extra.tags],
    });
  }
  const created = await importCases(ctx, rows, 'case.create');
  return created.map((c, i) => ({
    id: c.id,
    title: c.title,
    folder: folders.get(cases[i].folder)?.path ?? cases[i].folder,
  }));
}
