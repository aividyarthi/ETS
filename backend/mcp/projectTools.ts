import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { canEditProject } from '../auth/access.js';
import { automationStatus, priorities, testTypes } from '../config/enums.js';
import { Project, Tags } from '../models/index.js';
import { folderPath } from '../services/cases.js';
import { inWrite } from '../services/context.js';
import { listFoldersWithCounts } from '../services/folders.js';
import { createProject, visibleProjects } from '../services/projects.js';
import { addTool, checkVisible, id, page, paging, type Caller } from './tool.js';

const FOLDER_PAGE = 200;

const brief = async ({ user }: Caller, { id: projectId, key, name, detail }: Project) => ({
  id: projectId,
  key,
  name,
  detail,
  canWrite: await canEditProject(user, projectId),
});

export function addProjectTools(server: McpServer, caller: Caller): void {
  addTool(
    server,
    'list_projects',
    {
      description:
        'The projects you can see. canWrite tells whether you can create and change cases and plans there (project owner, manager or developer). Changes nothing.',
      input: z.strictObject({}),
      readOnly: true,
    },
    // shortcut: an access query per project; load the memberships once when people have hundreds of projects
    async () => ({
      projects: await Promise.all((await visibleProjects(caller.user)).map((p) => brief(caller, p))),
    })
  );

  addTool(
    server,
    'get_project',
    {
      description:
        "One project's folders with their paths and case counts, its tags, and the names allowed for priority, type and automation status. For anyone who can see the project. Read this before writing cases. 200 folders a page. Changes nothing.",
      input: z.strictObject({ projectId: id, page }),
      readOnly: true,
    },
    async ({ projectId, page: number }) => {
      await checkVisible(caller, projectId);
      const [project, folders, tags] = await Promise.all([
        Project.findByPk(projectId, { rejectOnEmpty: true }),
        listFoldersWithCounts(projectId),
        Tags.findAll({ where: { projectId }, order: [['name', 'ASC']] }),
      ]);
      const byId = new Map(folders.map((f) => [f.id, f]));
      const rows = folders.map((f) => ({
        id: f.id,
        path: folderPath(byId, f.id).join('/'),
        caseCount: f.caseCount,
      }));
      rows.sort((a, b) => (a.path < b.path ? -1 : 1));
      const { counts, offset, limit } = paging(rows.length, number, FOLDER_PAGE);
      return {
        ...(await brief(caller, project)),
        folderCount: counts.total,
        page: counts.page,
        pages: counts.pages,
        folders: rows.slice(offset, offset + limit),
        tags: tags.map((t) => t.name),
        allowed: { priority: priorities, type: testTypes, automationStatus },
      };
    }
  );

  addTool(
    server,
    'create_project',
    {
      description:
        'Creates a project with you as its owner. It is private: a person can add members or make it public in the app. Repeating a call makes a second project, so look in list_projects first, also when an answer got lost. Anyone with a key can use it.',
      input: z.strictObject({
        name: z.string().trim().min(1).max(255).describe('at most 255 characters'),
        key: z
          .string()
          .describe(
            'short and unique, like HC or CRM: 2-3 letters or digits, starting with a letter. Ask the person if they gave none'
          ),
        detail: z.string().max(255).default('').describe('at most 255 characters'),
      }),
      readOnly: false,
    },
    async ({ name, key, detail }) => {
      const project = await inWrite(caller.req, (ctx) =>
        createProject(ctx, caller.user.id, { name, key, detail, isPublic: false })
      );
      return brief(caller, project);
    }
  );
}
