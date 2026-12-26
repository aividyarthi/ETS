import { QueryTypes, type Transaction } from 'sequelize';
import { sequelize } from '../db.js';
import { automationStatus, priorities, testTypes } from '../config/enums.js';
import { HttpError } from '../http/errors.js';
import {
  Case, Folder, Plan, PlanQuery, Run, Tags, User, type PlanConditions, type PlanQueryKind,
} from '../models/index.js';
import { record, recordChanges, snapshot } from './audit.js';
import { caseTableRows } from './cases.js';
import type { WriteContext } from './context.js';
import { descendantFolderIds } from './folders.js';
import { takeNumbers } from './numbers.js';
import { isProjectPerson } from './people.js';

export type { PlanConditions };

export type QueryInput =
  | { kind: 'list'; title?: string; caseIds: number[] }
  | { kind: 'folders'; title?: string; folderIds: number[] }
  | { kind: 'conditions'; title?: string; conditions: PlanConditions };

export interface QueryRow {
  kind: PlanQueryKind;
  title: string;
  caseIds: number[];
  folderIds: number[];
  conditions: PlanConditions;
}

export type ResolvedCase = { caseId: number; queryIds: number[] };

const enums = { priority: priorities, type: testTypes, automationStatus } as const;
const labels = { priority: 'Priority', type: 'Type', automationStatus: 'Automation' } as const;
const conditionKeys = ['priority', 'type', 'automationStatus', 'ownerUserId', 'tagIds', 'folderIds'] as const;

/** A run is open unless it is done (4) or closed (5). */
export const CLOSED_RUN_STATES = [4, 5];
const FAILING = [2, 3, 5]; // failed, retest, blocked

const bad = (error: string) => new HttpError(400, { error });
const outside = (field: string) => bad(`${field} has a value outside this project`);
const unique = <T>(values: T[]) => [...new Set(values)];
const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
// 'smokeSanity' -> 'Smoke sanity', 'automation-not-required' -> 'Automation not required'
const words = (code: string) => {
  const s = code.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function idList(field: string, values: unknown): number[] {
  if (!Array.isArray(values) || !values.every(isId)) throw bad(`${field} must be a list of ids`);
  return unique(values);
}

/** The project's live folders whose ids are all in the project, by id; 400 otherwise. */
async function projectFolders(ctx: WriteContext | null, projectId: number, field: string, ids: number[]) {
  const folders = await Folder.findAll({ where: { id: ids, projectId }, transaction: ctx?.transaction });
  if (folders.length !== ids.length) throw outside(field);
  const byId = new Map(folders.map((f) => [f.id, f.name]));
  return ids.map((id) => byId.get(id) as string);
}

/** Checks a query against its project and returns the row to store, with a default title. */
export async function validateQuery(ctx: WriteContext | null, projectId: number, q: QueryInput): Promise<QueryRow> {
  const transaction = ctx?.transaction;
  const given = typeof q?.title === 'string' ? q.title.trim() : '';
  const row = (kind: PlanQueryKind, title: string, rest: Partial<QueryRow>): QueryRow => ({
    kind, title: given || title, caseIds: [], folderIds: [], conditions: {}, ...rest,
  });

  if (q?.kind === 'list') {
    const caseIds = idList('caseIds', q.caseIds);
    if (caseIds.length === 0) throw bad('The query is empty');
    // a deleted case may stay on a list (it drops out when resolved); it must still be one of the project's
    const found = await Case.count({
      where: { id: caseIds },
      include: [{ model: Folder, where: { projectId }, paranoid: false, attributes: [] }],
      paranoid: false,
      transaction,
    });
    if (found !== caseIds.length) throw outside('caseIds');
    return row('list', 'List', { caseIds });
  }

  if (q?.kind === 'folders') {
    const folderIds = idList('folderIds', q.folderIds);
    if (folderIds.length === 0) throw bad('The query is empty');
    const names = await projectFolders(ctx, projectId, 'folderIds', folderIds);
    return row('folders', `Folders: ${names.join(', ')}`, { folderIds });
  }

  if (q?.kind === 'conditions') {
    const input = (q.conditions ?? {}) as Record<string, unknown>;
    const conditions: PlanConditions = {};
    const parts: string[] = [];
    for (const key of conditionKeys) {
      const values = input[key];
      if (values === undefined || (Array.isArray(values) && values.length === 0)) continue;
      if (!Array.isArray(values)) throw bad(`${key} must be a list`);
      if (key === 'priority' || key === 'type' || key === 'automationStatus') {
        const codes = enums[key];
        if (!values.every((v) => Number.isInteger(v) && v >= 0 && v < codes.length)) throw bad(`${key} has an unknown value`);
        conditions[key] = unique(values as number[]);
        parts.push(`${labels[key]} is ${conditions[key].map((v) => words(codes[v])).join(' or ')}`);
      } else if (key === 'ownerUserId') {
        const owners = unique(values as unknown[]);
        if (!owners.every((v) => v === null || isId(v))) throw bad('ownerUserId must be a list of ids or null');
        const people = owners.filter((v): v is number => v !== null);
        for (const userId of people) {
          if (!(await isProjectPerson(ctx, projectId, userId))) throw outside('ownerUserId');
        }
        const names = new Map(
          (await User.findAll({ where: { id: people }, attributes: ['id', 'username'], transaction })).map((u) => [u.id, u.username])
        );
        conditions.ownerUserId = owners as (number | null)[];
        parts.push(`Owner is ${conditions.ownerUserId.map((v) => (v === null ? 'nobody' : names.get(v))).join(' or ')}`);
      } else if (key === 'tagIds') {
        const tagIds = idList('tagIds', values);
        const tags = await Tags.findAll({ where: { id: tagIds, projectId }, transaction });
        if (tags.length !== tagIds.length) throw outside('tagIds');
        const names = new Map(tags.map((t) => [t.id, t.name]));
        conditions.tagIds = tagIds;
        parts.push(`Tags has any of ${tagIds.map((id) => names.get(id)).join(', ')}`);
      } else {
        const folderIds = idList('folderIds', values);
        const names = await projectFolders(ctx, projectId, 'folderIds', folderIds);
        conditions.folderIds = folderIds;
        parts.push(`Folder is ${names.join(' or ')}`);
      }
    }
    if (parts.length === 0) throw bad('The query is empty');
    return row('conditions', parts.join(' and '), { conditions });
  }

  throw bad('kind must be list, folders or conditions');
}

type StoredQuery = Pick<QueryRow, 'kind' | 'caseIds' | 'folderIds' | 'conditions'> & { id: number };

const LIVE_CASES = `FROM cases c JOIN folders f ON f.id = c."folderId"
      WHERE f."projectId" = :projectId AND c."deletedAt" IS NULL AND f."deletedAt" IS NULL`;

/** Each query's condition on LIVE_CASES, in SQL; every value is a replacement, `bind` adds one. */
async function matchConditions(projectId: number, queries: StoredQuery[], transaction?: Transaction) {
  const folders = await Folder.findAll({ where: { projectId }, attributes: ['id', 'parentFolderId'], transaction });
  const replacements: Record<string, unknown> = { projectId };
  let n = 0;
  const bind = (value: unknown) => {
    const name = `v${n++}`;
    replacements[name] = value;
    return `:${name}`;
  };
  // an empty set matches nothing (IN () is not valid SQL)
  const inSet = (column: string, ids: number[]) => (ids.length ? `${column} IN (${bind(ids)})` : 'FALSE');
  const expand = (ids: number[]) => descendantFolderIds(folders, ids);

  const conditions = queries.map((q) => {
    const where: string[] = [];
    if (q.kind === 'list') where.push(inSet('c.id', q.caseIds));
    else if (q.kind === 'folders') where.push(inSet('c."folderId"', expand(q.folderIds)));
    else {
      const c = q.conditions;
      for (const key of ['priority', 'type', 'automationStatus'] as const) {
        if (c[key]?.length) where.push(inSet(`c."${key}"`, c[key]));
      }
      if (c.ownerUserId?.length) {
        const people = c.ownerUserId.filter((v): v is number => v !== null);
        const either = [...(people.length ? [inSet('c."ownerUserId"', people)] : [])];
        if (c.ownerUserId.includes(null)) either.push('c."ownerUserId" IS NULL');
        where.push(`(${either.join(' OR ')})`);
      }
      if (c.tagIds?.length) {
        where.push(`EXISTS (SELECT 1 FROM "caseTags" ct WHERE ct."caseId" = c.id AND ${inSet('ct."tagId"', c.tagIds)})`);
      }
      if (c.folderIds?.length) where.push(inSet('c."folderId"', expand(c.folderIds)));
      if (where.length === 0) where.push('FALSE'); // a stored query with no conditions matches nothing
    }
    return `(${where.join(' AND ')})`;
  });

  return { conditions, replacements, bind };
}

/** Each live case of the project that any query matches, once, with the ids of the queries that match it. */
export async function resolveQueries(
  projectId: number,
  queries: StoredQuery[],
  transaction?: Transaction
): Promise<ResolvedCase[]> {
  if (queries.length === 0) return [];
  const { conditions, replacements, bind } = await matchConditions(projectId, queries, transaction);
  const selects = queries.map(
    (q, i) => `SELECT c.id AS "caseId", ${bind(q.id)}::int AS "queryId" ${LIVE_CASES} AND ${conditions[i]}`
  );
  return sequelize.query<ResolvedCase>(
    `SELECT "caseId", array_agg(DISTINCT "queryId" ORDER BY "queryId") AS "queryIds"
     FROM (${selects.join('\nUNION ALL\n')}) matches GROUP BY "caseId" ORDER BY "caseId"`,
    { replacements, type: QueryTypes.SELECT, transaction }
  );
}

/** The plan's cases, worked out now from its live queries. */
export async function resolvePlan(planId: number, transaction?: Transaction): Promise<ResolvedCase[]> {
  const plan = await Plan.findByPk(planId, { transaction });
  if (!plan) throw new HttpError(404, 'Plan not found');
  const queries = await PlanQuery.findAll({ where: { planId }, order: [['id', 'ASC']], transaction });
  return resolveQueries(plan.projectId, queries, transaction);
}

// ---- writes: every event is recorded against the plan, so its History shows plan and query changes together

export interface PlanBody {
  title?: string;
  description?: string | null;
}

const PLAN_FIELDS = ['id', 'projectId', 'title', 'description', 'createdByUserId'] as const;
const planSnapshot = (plan: Plan) => Object.fromEntries(PLAN_FIELDS.map((k) => [k, plan[k]]));
const querySnapshot = (q: PlanQuery | (QueryRow & { id: number })) => ({
  queryId: q.id, kind: q.kind, title: q.title, caseIds: q.caseIds, folderIds: q.folderIds, conditions: q.conditions,
});
const planEntry = (action: string, plan: Plan) =>
  ({ action, entityType: 'plan', entityId: plan.id, projectId: plan.projectId }) as const;

function title(value: unknown): string {
  const t = typeof value === 'string' ? value.trim() : '';
  if (!t) throw bad('title is required');
  return t;
}

/** The plan, locked: changes to it and its queries go one after the other, and each records what it found. */
async function findPlan({ transaction }: WriteContext, planId: number): Promise<Plan> {
  const plan = await Plan.findByPk(planId, { lock: transaction.LOCK.NO_KEY_UPDATE, transaction });
  if (!plan) throw new HttpError(404, 'Plan not found');
  return plan;
}

async function findQuery(ctx: WriteContext, planId: number, queryId: number): Promise<PlanQuery> {
  const query = await PlanQuery.findOne({ where: { id: queryId, planId }, transaction: ctx.transaction });
  if (!query) throw new HttpError(404, 'Query not found');
  return query;
}

async function insertQuery(ctx: WriteContext, plan: Plan, row: QueryRow): Promise<PlanQuery> {
  const query = await PlanQuery.create({ ...row, planId: plan.id }, { transaction: ctx.transaction });
  await record(ctx, { ...planEntry('plan_query.create', plan), after: querySnapshot(query) });
  return query;
}

export async function createPlan(
  ctx: WriteContext,
  projectId: number,
  body: PlanBody & { queries?: QueryInput[] }
): Promise<Plan> {
  const rows = [];
  for (const q of body.queries ?? []) rows.push(await validateQuery(ctx, projectId, q));
  const plan = await Plan.create(
    { projectId, number: await takeNumbers(ctx, projectId, 'TP'), title: title(body.title), description: body.description ?? null, createdByUserId: ctx.actor.id },
    { transaction: ctx.transaction }
  );
  await record(ctx, { ...planEntry('plan.create', plan), after: snapshot(plan) });
  for (const row of rows) await insertQuery(ctx, plan, row);
  return plan;
}

export async function updatePlan(ctx: WriteContext, planId: number, body: PlanBody): Promise<Plan> {
  const plan = await findPlan(ctx, planId);
  const before = planSnapshot(plan);
  await plan.update(
    {
      ...(body.title !== undefined && { title: title(body.title) }),
      ...(body.description !== undefined && { description: body.description }),
    },
    { transaction: ctx.transaction }
  );
  await recordChanges(ctx, planEntry('plan.update', plan), before, planSnapshot(plan));
  return plan;
}

export async function deletePlan(ctx: WriteContext, planId: number): Promise<void> {
  const plan = await findPlan(ctx, planId);
  const queries = await PlanQuery.findAll({ where: { planId }, order: [['id', 'ASC']], transaction: ctx.transaction });
  for (const q of queries) await deleteQuery(ctx, planId, q.id);
  await plan.destroy({ transaction: ctx.transaction });
  await record(ctx, { ...planEntry('plan.delete', plan), before: snapshot(plan) });
}

export async function duplicatePlan(ctx: WriteContext, planId: number): Promise<Plan> {
  const source = await findPlan(ctx, planId);
  const queries = await PlanQuery.findAll({ where: { planId }, order: [['id', 'ASC']], transaction: ctx.transaction });
  const plan = await Plan.create(
    {
      projectId: source.projectId, number: await takeNumbers(ctx, source.projectId, 'TP'), title: `${source.title} (copy)`, description: source.description,
      createdByUserId: ctx.actor.id,
    },
    { transaction: ctx.transaction }
  );
  await record(ctx, { ...planEntry('plan.duplicate', plan), after: { ...snapshot(plan), sourcePlanId: source.id } });
  for (const q of queries) {
    await insertQuery(ctx, plan, { kind: q.kind, title: q.title, caseIds: q.caseIds, folderIds: q.folderIds, conditions: q.conditions });
  }
  return plan;
}

export async function addQuery(ctx: WriteContext, planId: number, q: QueryInput): Promise<PlanQuery> {
  const plan = await findPlan(ctx, planId);
  return insertQuery(ctx, plan, await validateQuery(ctx, plan.projectId, q));
}

export async function updateQuery(ctx: WriteContext, planId: number, queryId: number, q: QueryInput): Promise<PlanQuery> {
  const plan = await findPlan(ctx, planId);
  const query = await findQuery(ctx, planId, queryId);
  const before = querySnapshot(query);
  // a whole query is replaced: switching kind clears the other kinds' values
  await query.update(await validateQuery(ctx, plan.projectId, q), { transaction: ctx.transaction });
  await record(ctx, { ...planEntry('plan_query.update', plan), before, after: querySnapshot(query) });
  return query;
}

export async function deleteQuery(ctx: WriteContext, planId: number, queryId: number): Promise<void> {
  const plan = await findPlan(ctx, planId);
  const query = await findQuery(ctx, planId, queryId);
  await query.destroy({ transaction: ctx.transaction });
  await record(ctx, { ...planEntry('plan_query.delete', plan), before: querySnapshot(query) });
}

/**
 * Puts cases on the plan's fixed lists and takes cases off them. A case that a folder or condition brings in can't be
 * taken off; a list left empty goes.
 */
export async function updatePlanCases(ctx: WriteContext, planId: number, add: number[], remove: number[]): Promise<void> {
  const { transaction } = ctx;
  const plan = await findPlan(ctx, planId);
  const queries = await PlanQuery.findAll({ where: { planId }, order: [['id', 'ASC']], transaction });
  const lists = queries.filter((q) => q.kind === 'list').map((q) => ({ query: q, caseIds: q.caseIds }));
  const others = queries.filter((q) => q.kind !== 'list');
  const through = new Map((await resolveQueries(plan.projectId, others, transaction)).map((r) => [r.caseId, r.queryIds]));

  const wrong = unique(remove).flatMap((caseId) => {
    const queryIds = through.get(caseId);
    if (queryIds) {
      const names = others.filter((q) => queryIds.includes(q.id)).map((q) => `"${q.title}"`).join(' and ');
      return [`Case ${caseId} is in the plan through ${names}, so it can't be removed from here: a person can change that query in the app`];
    }
    return lists.some((l) => l.caseIds.includes(caseId)) ? [] : [`Case ${caseId} is not in this plan`];
  });
  if (wrong.length > 0) throw new HttpError(400, `Nothing was saved. ${wrong.join('. ')}.`);

  const listed = new Set(lists.flatMap((l) => l.caseIds));
  const added = unique(add).filter((id) => !listed.has(id));
  for (const [i, { query, caseIds }] of lists.entries()) {
    const now = [...caseIds.filter((id) => !remove.includes(id)), ...(i === 0 ? added : [])];
    if (now.length === 0) await deleteQuery(ctx, planId, query.id);
    else if (now.length !== caseIds.length || added.length > 0 && i === 0) {
      await updateQuery(ctx, planId, query.id, { kind: 'list', title: query.title, caseIds: now });
    }
  }
  if (lists.length === 0 && added.length > 0) await addQuery(ctx, planId, { kind: 'list', caseIds: added });
}

// ---- reads

/** How many live cases each plan has, by plan id, in one statement; a plan without queries is left out. */
async function planCaseCounts(projectId: number, planIds: number[]): Promise<Map<number, number>> {
  const queries = await PlanQuery.findAll({ where: { planId: planIds } });
  if (queries.length === 0) return new Map();
  const { conditions, replacements, bind } = await matchConditions(projectId, queries);
  const byPlan = new Map<number, string[]>();
  queries.forEach((q, i) => byPlan.set(q.planId, [...(byPlan.get(q.planId) ?? []), conditions[i]]));
  // OR: a case that several of a plan's queries match counts once
  const selects = [...byPlan].map(
    ([planId, matches]) => `SELECT ${bind(planId)}::int AS "planId", COUNT(*)::int AS n ${LIVE_CASES} AND (${matches.join(' OR ')})`
  );
  const rows = await sequelize.query<{ planId: number; n: number }>(selects.join('\nUNION ALL\n'), {
    replacements,
    type: QueryTypes.SELECT,
  });
  return new Map(rows.map((r) => [r.planId, r.n]));
}

/** The project's plans, newest first, each with its live case count, open runs and newest run date. */
export async function listPlans(projectId: number) {
  const plans = await Plan.findAll({ where: { projectId }, order: [['id', 'DESC']] });
  const counts = await planCaseCounts(projectId, plans.map((p) => p.id));
  const runStats = new Map(
    (plans.length
      ? await sequelize.query<{ planId: number; openRunCount: number; lastRunAt: Date }>(
          `SELECT "planId",
             COUNT(*) FILTER (WHERE state IS NULL OR state NOT IN (:closed))::int AS "openRunCount",
             MAX("createdAt") AS "lastRunAt"
           FROM runs WHERE "planId" IN (:planIds) AND "deletedAt" IS NULL GROUP BY "planId"`,
          { replacements: { planIds: plans.map((p) => p.id), closed: CLOSED_RUN_STATES }, type: QueryTypes.SELECT }
        )
      : []
    ).map((r) => [r.planId, r])
  );
  return plans.map((p) => ({
    id: p.id, number: p.number, title: p.title, description: p.description, caseCount: counts.get(p.id) ?? 0,
    openRunCount: runStats.get(p.id)?.openRunCount ?? 0,
    lastRunAt: runStats.get(p.id)?.lastRunAt ?? null,
    createdAt: p.createdAt, updatedAt: p.updatedAt,
  }));
}

/** The plan with its live queries, oldest query first; 404 when missing or deleted. */
export async function getPlan(planId: number) {
  const plan = await Plan.findByPk(planId);
  if (!plan) throw new HttpError(404, 'Plan not found');
  const queries = await PlanQuery.findAll({ where: { planId }, order: [['id', 'ASC']] });
  return { ...plan.get({ plain: true }), queries: queries.map((q) => q.get({ plain: true })) };
}

/** The plan's resolved cases as case table rows, each with the ids of the queries that brought it in. */
export async function planCases(planId: number, search?: string) {
  const plan = await Plan.findByPk(planId);
  if (!plan) throw new HttpError(404, 'Plan not found');
  const resolved = await resolvePlan(planId);
  const origins = new Map(resolved.map((r) => [r.caseId, r.queryIds]));
  const rows = await caseTableRows(plan.projectId, [...origins.keys()], search);
  return rows.map((row) => ({ ...row, origins: origins.get(row.id) ?? [] }));
}

/** The cases an unsaved query would match, for the live list while editing; stores nothing. */
export async function previewQuery(projectId: number, q: QueryInput) {
  const row = await validateQuery(null, projectId, q);
  const resolved = await resolveQueries(projectId, [{ ...row, id: 0 }]);
  return caseTableRows(projectId, resolved.map((r) => r.caseId));
}

/** Details, coverage, every live run made from the plan (newest first) and the failure grid over the newest `gridRuns`. */
export async function planOverview(planId: number, gridRuns = 10) {
  if (!Number.isInteger(gridRuns) || gridRuns < 1 || gridRuns > 50) throw bad('runs must be between 1 and 50');
  const plan = await Plan.findByPk(planId);
  if (!plan) throw new HttpError(404, 'Plan not found');
  const creator = plan.createdByUserId ? await User.findByPk(plan.createdByUserId, { attributes: ['username'] }) : null;
  const caseCount = (await resolvePlan(planId)).length;
  const projectCaseCount = await Case.count({
    include: [{ model: Folder, where: { projectId: plan.projectId }, attributes: [] }],
  });
  const runs = await Run.findAll({ where: { planId }, order: [['createdAt', 'DESC'], ['id', 'DESC']] });
  const runIds = runs.map((r) => r.id);
  const gridIds = runIds.slice(0, gridRuns);
  const select = <T extends object>(sql: string, ids: number[]) =>
    ids.length ? sequelize.query<T>(sql, { replacements: { ids }, type: QueryTypes.SELECT }) : Promise.resolve([] as T[]);
  const tallies = await select<{ runId: number; status: number; n: number }>(
    `SELECT "runId", status, COUNT(*)::int AS n FROM "runCases"
     WHERE "runId" IN (:ids) AND "deletedAt" IS NULL GROUP BY "runId", status`,
    runIds
  );
  // only the grid's runs: a plan run nightly by CI keeps every older run too
  const statuses = await select<{ runId: number; caseId: number; status: number; title: string; number: number }>(
    // deleted cases included: a run's results stay evidence
    `SELECT rc."runId", rc."caseId", rc.status, c.title, c.number
     FROM "runCases" rc JOIN cases c ON c.id = rc."caseId"
     WHERE rc."runId" IN (:ids) AND rc."deletedAt" IS NULL`,
    gridIds
  );

  const counts = new Map(runIds.map((id) => [id, {} as Record<number, number>]));
  for (const t of tallies) (counts.get(t.runId) as Record<number, number>)[t.status] = t.n;

  const column = new Map(gridIds.map((id, i) => [id, i]));
  const rows = new Map<number, { caseId: number; number: number; title: string; failCount: number; cells: (number | null)[] }>();
  for (const s of statuses) {
    const i = column.get(s.runId) as number;
    let row = rows.get(s.caseId);
    if (!row) rows.set(s.caseId, (row = { caseId: s.caseId, number: s.number, title: s.title, failCount: 0, cells: gridIds.map(() => null) }));
    row.cells[i] = s.status;
    if (FAILING.includes(s.status)) row.failCount++;
  }

  return {
    plan: {
      id: plan.id, title: plan.title, description: plan.description, createdByUserId: plan.createdByUserId,
      createdByName: creator?.username ?? null, createdAt: plan.createdAt,
    },
    caseCount,
    projectCaseCount,
    runs: runs.map((r) => {
      const c = counts.get(r.id) as Record<number, number>;
      return {
        id: r.id, name: r.name, state: r.state, createdAt: r.createdAt, updatedAt: r.updatedAt,
        total: Object.values(c).reduce((a, b) => a + b, 0), counts: c,
      };
    }),
    failureGrid: {
      runIds: gridIds,
      cases: [...rows.values()].sort((a, b) => b.failCount - a.failCount || a.caseId - b.caseId),
    },
  };
}
