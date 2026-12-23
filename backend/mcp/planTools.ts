import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { canSeeProject } from '../auth/access.js';
import { HttpError } from '../http/errors.js';
import { Folder, Plan, Tags, User, type PlanConditions } from '../models/index.js';
import { folderPath } from '../services/cases.js';
import { getPlan, listPlans, planCases } from '../services/plans.js';
import { briefRow } from './caseTools.js';
import { caseNames } from './names.js';
import { addTool, archivedRefusal, checkVisible, id, page, paging, type Caller } from './tool.js';

/** The plan, or a refusal that doesn't tell whether it exists. */
async function visiblePlan(caller: Caller, planId: number): Promise<Plan> {
  const plan = await Plan.findByPk(planId);
  if (plan && (await canSeeProject(caller.user, plan.projectId))) return plan;
  const archived = plan && (await archivedRefusal(caller, plan.projectId));
  if (archived) throw archived;
  throw new HttpError(404, `There is no plan ${planId} you can see. list_plans shows them.`);
}

/** Says in names what a plan's folder and condition queries ask for; what was deleted since is left out. */
async function describer(projectId: number, asked: PlanConditions[]) {
  const [folders, tags, people] = await Promise.all([
    Folder.findAll({ where: { projectId }, attributes: ['id', 'name', 'parentFolderId'] }),
    Tags.findAll({ where: { projectId } }),
    User.findAll({
      where: { id: asked.flatMap((c) => c.ownerUserId ?? []).filter((v) => v !== null) },
      attributes: ['id', 'username'],
    }),
  ]);
  const foldersById = new Map(folders.map((f) => [f.id, f]));
  const tagNames = new Map(tags.map((t) => [t.id, t.name]));
  const usernames = new Map(people.map((u) => [u.id, u.username]));
  const paths = (ids: number[]) =>
    ids.filter((v) => foldersById.has(v)).map((v) => folderPath(foldersById, v).join('/'));
  const conditions = (c: PlanConditions) => ({
    priority: c.priority?.map(caseNames.priority.nameOf),
    type: c.type?.map(caseNames.type.nameOf),
    automationStatus: c.automationStatus?.map(caseNames.automationStatus.nameOf),
    owners: c.ownerUserId?.map((v) => (v === null ? null : usernames.get(v))),
    tags: c.tagIds?.flatMap((v) => tagNames.get(v) ?? []),
    folders: c.folderIds && paths(c.folderIds),
  });
  return { paths, conditions };
}

export function addPlanTools(server: McpServer, caller: Caller): void {
  addTool(
    server,
    'list_plans',
    {
      description:
        "A project's test plans, newest first, with their case counts. 50 a page. For anyone who can see the project. Changes nothing.",
      input: z.strictObject({ projectId: id, page }),
      readOnly: true,
    },
    async ({ projectId, page: number }) => {
      await checkVisible(caller, projectId);
      const plans = await listPlans(projectId);
      const { counts, offset, limit } = paging(plans.length, number);
      return {
        ...counts,
        plans: plans.slice(offset, offset + limit).map(({ id: planId, title, description, caseCount }) => ({
          id: planId,
          title,
          description,
          caseCount,
        })),
      };
    }
  );

  addTool(
    server,
    'get_plan',
    {
      description:
        "One test plan: its queries (fixed lists, folders or conditions) and the cases they match now, short rows with the ids of the queries that match each, 50 a page. In a query's conditions a null owner means no owner, and an empty list means what it asked for was deleted, so the query matches nothing. For anyone who can see the plan's project. Changes nothing.",
      input: z.strictObject({ planId: id, page }),
      readOnly: true,
    },
    async ({ planId, page: number }) => {
      const { projectId } = await visiblePlan(caller, planId);
      const [plan, matched] = await Promise.all([getPlan(planId), planCases(planId)]);
      const { paths, conditions } = await describer(
        projectId,
        plan.queries.map((q) => q.conditions)
      );
      const { counts, offset, limit } = paging(matched.length, number);
      return {
        id: plan.id,
        projectId,
        title: plan.title,
        description: plan.description,
        queries: plan.queries.map((q) => ({
          id: q.id,
          kind: q.kind,
          title: q.title,
          ...(q.kind === 'folders' && { folders: paths(q.folderIds) }),
          ...(q.kind === 'conditions' && { conditions: conditions(q.conditions) }),
          caseCount: matched.filter((c) => c.origins.includes(q.id)).length,
        })),
        ...counts,
        cases: matched.slice(offset, offset + limit).map((c) => ({ ...briefRow(c), queryIds: c.origins })),
      };
    }
  );
}
