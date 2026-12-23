import { HttpError } from '../http/errors.js';
import { Case, CaseStep, CaseTag, Step, Tags } from '../models/index.js';
import { recordTogether } from './audit.js';
import { lockForImport, projectFolders, templateFor, type CaseStepRow } from './caseImport.js';
import { importCases, saveCaseFull, type CaseFields } from './cases.js';
import type { WriteContext } from './context.js';
import { createFolder } from './folders.js';
import { cleanText } from './importFile.js';
import { DEFAULT_CHOICES, problems } from './importRows.js';
import { assertNotArchived } from './projects.js';
import type { StepChange } from './steps.js';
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

/**
 * Which old step each new one goes on from, so results in open runs stay with their steps. Equal steps go together: from
 * the top, from the bottom, then wherever they moved. Between those, steps count as reworded when as many are left on
 * both sides. Anything else is new: losing a result is better than giving it to another step.
 * (The import matches by position, as designed.)
 */
export function stepChanges(before: CaseStepRow[], after: { step: string; result: string }[]): StepChange[] {
  const same = (old: CaseStepRow, text: { step: string; result: string }) =>
    cleanText(old.Step.step) === text.step && cleanText(old.Step.result) === text.result;
  const from = new Map<number, number>(); // new position to old
  const left = new Set(before.keys());
  const match = (i: number, j: number) => {
    from.set(i, j);
    left.delete(j);
  };
  const shorter = Math.min(before.length, after.length);
  let top = 0;
  while (top < shorter && same(before[top], after[top])) match(top, top++);
  for (let n = 1; n <= shorter - top && same(before[before.length - n], after[after.length - n]); n++) {
    match(after.length - n, before.length - n);
  }
  after.forEach((text, i) => {
    const moved = from.has(i) ? undefined : [...left].find((j) => same(before[j], text));
    if (moved !== undefined) match(i, moved);
  });
  for (let i = 0; i < after.length; i++) {
    if (from.has(i)) continue;
    let end = i;
    while (end < after.length && !from.has(end)) end++;
    const start = i === 0 ? 0 : (from.get(i - 1) as number) + 1;
    const stop = from.get(end) ?? before.length;
    if (stop - start === end - i && [...Array(end - i).keys()].every((n) => left.has(start + n))) {
      for (let n = 0; i + n < end; n++) match(i + n, start + n);
    }
    i = end;
  }
  const kept = after.map((text, i): StepChange => {
    const caseSteps = { stepNo: i + 1 };
    const old: CaseStepRow | undefined = before[from.get(i) ?? -1];
    if (!old) return { ...text, caseSteps, editState: 'new' };
    const unchanged = old.stepNo === i + 1 && same(old, text);
    return { id: old.stepId, ...text, caseSteps, editState: unchanged ? 'notChanged' : 'changed' };
  });
  return [...kept, ...[...left].map((j): StepChange => ({ id: before[j].stepId, editState: 'deleted' }))];
}

export type DraftChanges = Partial<Omit<Draft, 'folder' | 'source'>>;

/** Changes the given fields of a case and tags it `ai-draft`; refused when the case changed since `version`. */
export async function updateDraft(
  ctx: WriteContext,
  projectId: number,
  caseId: number,
  version: string,
  changes: DraftChanges
): Promise<{ id: number; version: string }> {
  const { transaction } = ctx;
  if (Object.values(changes).every((v) => v === undefined)) {
    throw new HttpError(400, 'Give at least one field to change.');
  }
  await assertNotArchived(ctx, projectId);
  // before the case, the order an import takes them in; two edits at once would both make the tag
  await lockForImport(transaction, projectId, []);
  const current = await Case.findByPk(caseId, { lock: transaction.LOCK.NO_KEY_UPDATE, transaction });
  if (!current) throw new HttpError(404, `Case ${caseId} was deleted.`);
  if (current.updatedAt.toISOString() !== version) {
    throw new HttpError(
      409,
      `Case ${caseId} was changed since you read it. Read it again with get_cases and send the change with its new version.`
    );
  }
  const links = (await CaseStep.findAll({
    where: { caseId },
    include: [Step],
    order: [
      ['stepNo', 'ASC'],
      ['id', 'ASC'],
    ],
    transaction,
  })) as CaseStepRow[];
  const projectTags = await tagsToUse(ctx, projectId);
  const tagIds = new Set((await CaseTag.findAll({ where: { caseId }, transaction })).map((t) => t.tagId));

  const title = changes.title === undefined ? current.title : cleanText(changes.title);
  const steps = changes.steps && cleanSteps(changes.steps);
  const expectedResult = changes.expectedResult === undefined ? undefined : cleanText(changes.expectedResult);
  const hasSteps = steps ? steps.length > 0 : current.template === 1;
  const kept = projectTags.filter((t) => tagIds.has(t.id) && t.name !== DRAFT_TAG);
  const extra = changes.tags ? extraTags(projectTags, changes.tags) : { tags: kept, wrong: [] };
  const wrong = [
    ...(changes.title === undefined ? [] : problems({ key: null, fields: { title } })),
    ...stepProblems(steps ?? []),
    ...outcomeProblems(),
    ...extra.wrong,
    ...(!changes.tags && kept.length > MAX_EXTRA_TAGS
      ? [
          `This case has ${kept.length} tags, so there is no room for ${DRAFT_TAG}, which every case you change gets. Ask the person which tag may go, then send tags with at most ${MAX_EXTRA_TAGS}`,
        ]
      : []),
  ];
  if (wrong.length > 0) throw new HttpError(400, `Nothing was saved. ${wrong.join('. ')}.`);

  const aiDraft = await draftTag(ctx, projectId, projectTags);
  const text = (value: string | undefined, before: string | null) => (value === undefined ? before : cleanText(value));
  await saveCaseFull(ctx, caseId, {
    fields: {
      ...(current.get({ plain: true }) as CaseFields),
      title,
      description: text(changes.description, current.description),
      preConditions: text(changes.preConditions, current.preConditions),
      expectedResults: expectedResult ?? current.expectedResults,
      priority: changes.priority ?? current.priority,
      type: changes.type ?? current.type,
      automationStatus: changes.automationStatus ?? current.automationStatus,
      template: steps ? templateFor(steps) : current.template,
    },
    steps: steps ? stepChanges(links, steps) : [],
    tagIds: [aiDraft, ...extra.tags].map((t) => t.id),
    expectedUpdatedAt: version,
  });
  await current.reload({ transaction });
  return { id: caseId, version: current.updatedAt.toISOString() };

  function outcomeProblems(): string[] {
    if (steps?.length && expectedResult) return ['Give steps or expectedResult, not both'];
    if (!steps && hasSteps && expectedResult !== undefined) {
      return ['This case has steps: send steps as an empty list to replace them with one expectedResult'];
    }
    const touched = steps !== undefined || expectedResult !== undefined;
    // an old expected result under the steps isn't shown, so it doesn't come back unasked
    const outcome = expectedResult ?? (current?.template === 1 ? '' : current?.expectedResults);
    return touched && !hasSteps && !outcome ? ['Give steps or an expectedResult'] : [];
  }
}
