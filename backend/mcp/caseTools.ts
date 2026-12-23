import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { canSeeProject } from '../auth/access.js';
import { HttpError } from '../http/errors.js';
import { Case, Folder, Step, Tags } from '../models/index.js';
import { folderPath, listCaseTable, type CaseWithSteps } from '../services/cases.js';
import { caseNames } from './names.js';
import { addTool, checkVisible, id, type Caller } from './tool.js';

const PAGE = 50;
export const page = z.number().int().positive().default(1).describe('50 cases a page');

type NamedCase = Pick<Case, 'id' | 'title' | 'priority' | 'type' | 'automationStatus'> & { Tags?: { name: string }[] };

/** What every answer tells about a case. */
export const brief = (c: NamedCase, path: string[]) => ({
  id: c.id,
  title: c.title,
  folder: path.join('/'),
  priority: caseNames.priority.nameOf(c.priority),
  type: caseNames.type.nameOf(c.type),
  automationStatus: caseNames.automationStatus.nameOf(c.automationStatus),
  tags: (c.Tags ?? []).map((t) => t.name).sort(),
});

/** One page of case table rows. */
export const paged = <T extends { folderPath: string[] }>(rows: T[], number: number) => ({
  total: rows.length,
  page: number,
  pages: Math.ceil(rows.length / PAGE),
  rows: rows.slice((number - 1) * PAGE, number * PAGE).map((row) => ({
    row,
    brief: brief(row as unknown as NamedCase, row.folderPath),
  })),
});

/** The id of the project's tag with this name, in any case; as text, for a filter. */
async function tagFilter(projectId: number, name: string | undefined): Promise<string | undefined> {
  if (name === undefined) return undefined;
  const tags = await Tags.findAll({ where: { projectId } });
  const tag = tags.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
  if (!tag) throw new HttpError(400, `This project has no tag "${name}". get_project lists its tags.`);
  return String(tag.id);
}

async function readCases({ user }: Caller, caseIds: number[]) {
  const found = (await Case.findAll({
    where: { id: caseIds },
    include: [
      { model: Folder, attributes: ['projectId'], required: true },
      { model: Step, through: { attributes: ['stepNo'] } },
      { model: Tags, attributes: ['name'], through: { attributes: [] } },
    ],
  })) as (CaseWithSteps & { Folder: Folder; Tags: Tags[] })[];
  const visible = new Set<number>();
  for (const projectId of new Set(found.map((c) => c.Folder.projectId))) {
    if (await canSeeProject(user, projectId)) visible.add(projectId);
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
      ...brief(c, folderPath(foldersById, c.folderId)),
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

export function addCaseTools(server: McpServer, caller: Caller): void {
  addTool(
    server,
    'find_cases',
    {
      description:
        'Finds test cases in a project by text in the title, description or key, by folder (its subfolders included), tag, priority or type. Without filters it lists them all. Short rows; get_cases reads cases in full. For anyone who can see the project. Changes nothing.',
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
      const { cases } = await listCaseTable(projectId, folderId ?? null, {
        search,
        tag: await tagFilter(projectId, tag),
        priority: priority?.toString(),
        type: type?.toString(),
      });
      const { rows, ...counts } = paged(cases, number);
      return { ...counts, cases: rows.map((r) => r.brief) };
    }
  );

  addTool(
    server,
    'get_cases',
    {
      description:
        "Up to 20 test cases in full: preconditions, steps with expected results (or one expected result), tags, and the version that update_case needs. For anyone who can see the cases' project. Changes nothing.",
      input: z.strictObject({ caseIds: z.array(id).min(1).max(20) }),
      readOnly: true,
    },
    async ({ caseIds }) => ({ cases: await readCases(caller, [...new Set(caseIds)]) })
  );
}
