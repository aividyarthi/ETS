import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { canSeeProject } from '../auth/access.js';
import { HttpError } from '../http/errors.js';
import { Case, Folder, Plan, Tags, User, type PlanConditions } from '../models/index.js';
import { folderPath } from '../services/cases.js';
import { inWrite, type WriteContext } from '../services/context.js';
import {
  createPlan,
  getPlan,
  listPlans,
  planCases,
  resolvePlan,
  updatePlan,
  updatePlanCases,
} from '../services/plans.js';
import { itemRef } from '../services/numbers.js';
import { assertNotArchived, projectKeyOf } from '../services/projects.js';
import { briefRow } from './caseTools.js';
import { caseNames } from './names.js';
import { addTool, archivedRefusal, checkVisible, checkWritable, id, page, paging, type Caller } from './tool.js';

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

/** Refuses cases that are deleted or in another project; the service takes deleted ones, for lists that have them. */
async function checkCases(projectId: number, caseIds: number[]): Promise<void> {
  const found = await Case.findAll({
    where: { id: caseIds },
    attributes: ['id'],
    include: [{ model: Folder, where: { projectId }, attributes: [] }],
  });
  const here = new Set(found.map((c) => c.id));
  const missing = [...new Set(caseIds)].filter((caseId) => !here.has(caseId));
  if (missing.length > 0)
    throw new HttpError(400, `These cases are not in project ${projectId}: ${missing.join(', ')}.`);
}

const caseIds = z.array(id).max(1000);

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
      const [plans, key] = await Promise.all([listPlans(projectId), projectKeyOf(projectId)]);
      const { counts, offset, limit } = paging(plans.length, number);
      return {
        ...counts,
        plans: plans.slice(offset, offset + limit).map(({ id: planId, number: planNumber, title, description, caseCount }) => ({
          id: planId,
          ref: itemRef(key, 'TP', planNumber),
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
      const { projectId, number: planNumber } = await visiblePlan(caller, planId);
      const [plan, matched, key] = await Promise.all([getPlan(planId), planCases(planId), projectKeyOf(projectId)]);
      const { paths, conditions } = await describer(
        projectId,
        plan.queries.map((q) => q.conditions)
      );
      const { counts, offset, limit } = paging(matched.length, number);
      return {
        id: plan.id,
        ref: itemRef(key, 'TP', planNumber),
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
        cases: matched.slice(offset, offset + limit).map((c) => ({ ...briefRow(c, key), queryIds: c.origins })),
      };
    }
  );

  const saved = async ({ transaction }: WriteContext, { id: planId, projectId, number, title }: Plan) => ({
    id: planId,
    ref: itemRef(await projectKeyOf(projectId, transaction), 'TP', number),
    title,
    caseCount: (await resolvePlan(planId, transaction)).length,
  });

  addTool(
    server,
    'create_plan',
    {
      description:
        "Creates a test plan with a fixed list of up to 1000 cases of the project; update_plan adds more. Repeating a call makes a second plan, so look in list_plans first when an answer got lost. Needs the project's owner, manager or developer role.",
      input: z.strictObject({
        projectId: id,
        title: z.string(),
        description: z.string().optional(),
        caseIds: caseIds.min(1),
      }),
      readOnly: false,
    },
    async ({ projectId, title, description, caseIds: chosen }) => {
      await checkWritable(caller, projectId);
      await checkCases(projectId, chosen);
      return inWrite(caller.req, async (ctx) => {
        await assertNotArchived(ctx, projectId);
        return saved(
          ctx,
          await createPlan(ctx, projectId, { title, description, queries: [{ kind: 'list', caseIds: chosen }] })
        );
      });
    }
  );

  addTool(
    server,
    'update_plan',
    {
      description:
        "Changes a test plan's title or description, puts cases on its fixed list, or takes them off. What you leave out stays. A case that is in the plan because of a folder or condition can't be taken off. Needs the project's owner, manager or developer role.",
      input: z.strictObject({
        planId: id,
        title: z.string().optional(),
        description: z.string().optional(),
        addCaseIds: caseIds.default([]),
        removeCaseIds: caseIds.default([]),
      }),
      readOnly: false,
      overwrites: true,
    },
    async ({ planId, title, description, addCaseIds, removeCaseIds }) => {
      const { projectId } = await visiblePlan(caller, planId);
      await checkWritable(caller, projectId);
      if (title === undefined && description === undefined && !addCaseIds.length && !removeCaseIds.length) {
        throw new HttpError(400, 'Give at least one field to change.');
      }
      const both = addCaseIds.find((caseId) => removeCaseIds.includes(caseId));
      if (both) throw new HttpError(400, `Case ${both} is in both addCaseIds and removeCaseIds.`);
      await checkCases(projectId, addCaseIds);
      return inWrite(caller.req, async (ctx) => {
        await assertNotArchived(ctx, projectId);
        await updatePlanCases(ctx, planId, addCaseIds, removeCaseIds);
        return saved(ctx, await updatePlan(ctx, planId, { title, description }));
      });
    }
  );
}
