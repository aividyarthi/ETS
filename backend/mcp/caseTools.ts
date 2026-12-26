import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { canSeeProject } from '../auth/access.js';
import { HttpError } from '../http/errors.js';
import { Case, Folder, Project, Step, Tags } from '../models/index.js';
import { createDrafts, updateDraft } from '../services/caseDrafts.js';
import { folderPath, listCaseTable, type CaseWithSteps } from '../services/cases.js';
import { inWrite } from '../services/context.js';
import { itemRef } from '../services/numbers.js';
import { projectKeyOf } from '../services/projects.js';
import { tagNamed } from '../services/tags.js';
import { caseNames } from './names.js';
import { addTool, archivedRefusal, checkVisible, checkWritable, id, page, paging, type Caller } from './tool.js';

/** Characters in one answer: well under the 25,000 tokens Claude Code takes. */
const MAX_ANSWER = 60_000;

type NamedCase = Pick<Case, 'id' | 'number' | 'title' | 'priority' | 'type' | 'automationStatus' | 'externalId'> & {
  Tags?: { name: string }[];
};

/** What every answer tells about a case. */
export const brief = (c: NamedCase, path: string[], projectKey: string) => ({
  id: c.id,
  ref: itemRef(projectKey, 'TC', c.number),
  ...(c.externalId && { key: c.externalId }),
  title: c.title,
  folder: path.join('/'),
  priority: caseNames.priority.nameOf(c.priority),
  type: caseNames.type.nameOf(c.type),
  automationStatus: caseNames.automationStatus.nameOf(c.automationStatus),
  tags: (c.Tags ?? []).map((t) => t.name).sort(),
});

/** The same for a row of the case table. */
export const briefRow = (row: { folderPath: string[] }, projectKey: string) =>
  brief(row as unknown as NamedCase, row.folderPath, projectKey);

/** The id of the project's tag with this name, as text for a filter. */
async function tagFilter(projectId: number, name: string | undefined): Promise<string | undefined> {
  if (name === undefined) return undefined;
  const tag = tagNamed(await Tags.findAll({ where: { projectId } }), name);
  if (!tag) throw new HttpError(400, `This project has no tag "${name}". get_project lists its tags.`);
  return String(tag.id);
}

async function readCases(caller: Caller, caseIds: number[]) {
  const found = (await Case.findAll({
    where: { id: caseIds },
    include: [
      { model: Folder, attributes: ['projectId'], required: true, include: [{ model: Project, attributes: ['key'] }] },
      { model: Step, through: { attributes: ['stepNo'] } },
      { model: Tags, attributes: ['name'], through: { attributes: [] } },
    ],
  })) as (CaseWithSteps & { Folder: Folder & { Project: Project }; Tags: Tags[] })[];
  const visible = new Set<number>();
  for (const projectId of new Set(found.map((c) => c.Folder.projectId))) {
    if (await canSeeProject(caller.user, projectId)) visible.add(projectId);
    else {
      const archived = await archivedRefusal(caller, projectId);
      if (archived) throw archived;
    }
  }
  const byId = new Map(found.filter((c) => visible.has(c.Folder.projectId)).map((c) => [c.id, c]));
  const missing = caseIds.filter((caseId) => !byId.has(caseId));
  if (missing.length > 0) {
    throw new HttpError(404, `These cases don't exist or you can't see them: ${missing.join(', ')}.`);
  }
  const folders = await Folder.findAll({
    where: { projectId: [...visible] },
    attributes: ['id', 'name', 'parentFolderId'],
  });
  const foldersById = new Map(folders.map((f) => [f.id, f]));
  const inOrder = caseIds.flatMap((caseId) => byId.get(caseId) ?? []);
  return inOrder.map((c) => {
    const steps = [...(c.Steps ?? [])].sort((a, b) => a.CaseStep.stepNo - b.CaseStep.stepNo);
    return {
      ...brief(c, folderPath(foldersById, c.folderId), c.Folder.Project.key),
      projectId: c.Folder.projectId,
      description: c.description,
      preConditions: c.preConditions,
      // as in the app: a case has steps or one expected result, by its template
      ...(c.template === 1
        ? { steps: steps.map((s) => ({ step: s.step, expectedResult: s.result })) }
        : { expectedResult: c.expectedResults }),
      version: c.updatedAt.toISOString(),
    };
  });
}

const step = z.strictObject({ step: z.string(), expectedResult: z.string() });

/** The fields of a case an assistant may set. */
const caseFields = {
  description: z.string().optional(),
  preConditions: z.string().optional(),
  steps: z.array(step).max(200).optional().describe('in order; instead of expectedResult'),
  expectedResult: z.string().optional().describe('for a case without steps'),
  priority: caseNames.priority.input.optional(),
  type: caseNames.type.input.optional(),
  automationStatus: caseNames.automationStatus.input.optional(),
  tags: z.array(z.string()).optional().describe('at most 4 tags the project already has, besides ai-draft'),
};
const newCase = {
  title: z.string().describe('at most 255 characters'),
  folder: z.string().describe('path from the project root, as get_project shows them, such as Login/Password reset'),
  source: z
    .string()
    .describe(
      'where in the spec the case comes from, such as "login-spec.md, 2.3 Lockout"; saved as the last line of the description'
    ),
  ...caseFields,
};

export function addCaseTools(server: McpServer, caller: Caller): void {
  addTool(
    server,
    'find_cases',
    {
      description:
        'Finds test cases in a project by text in the title, description or key, by folder (its subfolders included), tag, priority or type. Without filters it lists them all. Short rows; get_cases reads cases in full. 50 a page. For anyone who can see the project. Changes nothing.',
      input: z.strictObject({
        projectId: id,
        search: z.string().max(100).optional(),
        folderId: id.optional().describe('from get_project'),
        tag: z.string().optional().describe('a tag name from get_project'),
        priority: caseNames.priority.input.optional(),
        type: caseNames.type.input.optional(),
        page,
      }),
      readOnly: true,
    },
    async ({ projectId, search, folderId, tag, priority, type, page: number }) => {
      await checkVisible(caller, projectId);
      if (folderId && !(await Folder.findOne({ where: { id: folderId, projectId } }))) {
        throw new HttpError(404, `This project has no folder ${folderId}. get_project lists its folders.`);
      }
      const filters = {
        search,
        tag: await tagFilter(projectId, tag),
        priority: priority?.toString(),
        type: type?.toString(),
      };
      const { cases, total } = await listCaseTable(projectId, folderId ?? null, filters, paging(0, number));
      const key = await projectKeyOf(projectId);
      return { ...paging(total, number).counts, cases: cases.map((c) => briefRow(c, key)) };
    }
  );

  addTool(
    server,
    'create_cases',
    {
      description:
        "Creates 1 to 100 test cases with you as their owner, in the given folders; missing folders are created. Each case needs steps or an expectedResult, not both; left out, priority is medium, type is other and automationStatus is automation-not-required. All or nothing: a refusal lists what is wrong with each case. A title that is already in the folder is refused, so repeating a call is safe. At most 1 MB a call: split a larger batch. Each case gets the tag ai-draft, for a person to remove after review. Needs the project's owner, manager or developer role.",
      input: z.strictObject({ projectId: id, cases: z.array(z.strictObject(newCase)).min(1).max(100) }),
      readOnly: false,
    },
    async ({ projectId, cases }) => {
      await checkWritable(caller, projectId);
      return { created: await inWrite(caller.req, (ctx) => createDrafts(ctx, projectId, cases)) };
    }
  );

  addTool(
    server,
    'update_case',
    {
      description:
        "Changes the given fields of one test case; what you leave out stays. steps, when given, replaces the whole list, and tags all tags except ai-draft. description replaces the text, so keep its last line, Source: .... Needs the case's version; if someone changed the case since, it is refused: read it again. The case gets the tag ai-draft again, for a person to review. The change shows in open runs, not in signed-off ones. Needs the project's owner, manager or developer role.",
      input: z.strictObject({
        caseId: id,
        version: z.string().describe('from get_cases, or from the answer of your last update_case'),
        title: z.string().optional().describe('at most 255 characters'),
        ...caseFields,
      }),
      readOnly: false,
      overwrites: true,
    },
    async ({ caseId, version, ...changes }) => {
      const [{ projectId }] = await readCases(caller, [caseId]);
      await checkWritable(caller, projectId);
      return inWrite(caller.req, (ctx) => updateDraft(ctx, projectId, caseId, version, changes));
    }
  );

  addTool(
    server,
    'get_cases',
    {
      description:
        "Up to 20 test cases in full: preconditions, steps with expected results (or one expected result), tags, and the version that update_case needs. When the texts are too long for one answer, leftOut names the cases to read in another call. For anyone who can see the cases' project. Changes nothing.",
      input: z.strictObject({ caseIds: z.array(id).min(1).max(20) }),
      readOnly: true,
    },
    async ({ caseIds }) => {
      const all = await readCases(caller, [...new Set(caseIds)]);
      let length = 0;
      const tooLong = all.findIndex((c, i) => (length += JSON.stringify(c).length) > MAX_ANSWER && i > 0);
      if (tooLong < 0) return { cases: all };
      return {
        cases: all.slice(0, tooLong),
        leftOut: {
          caseIds: all.slice(tooLong).map((c) => c.id),
          reason: 'The answer would be too long. Read these in another call.',
        },
      };
    }
  );
}
