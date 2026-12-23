import type express from 'express';
import { HttpError } from '../http/errors.js';
import {
  Case,
  CaseAttachment,
  Folder,
  Member,
  Plan,
  Project,
  Run,
  RunCase,
  RunCaseAttachment,
  RunCaseStep,
  type User,
} from '../models/index.js';
import { AUDITOR, roles, memberRoles } from './settings.js';

export type Level = 'owner' | 'restorer' | 'manager' | 'signer' | 'developer' | 'reporter' | 'visible';
export type Source =
  | 'projectId'
  | 'folderId'
  | 'caseId'
  | 'runId'
  | 'runCaseId'
  | 'planId'
  | 'attachmentId'
  | 'commentable';

type Id = string | number;
type ProjectWithMembers = Project & { Members?: Member[] };

const forbidden = () => new HttpError(403, { error: 'Forbidden' });
const roleIndex = (uid: string) => memberRoles.findIndex((entry) => entry.uid === uid);

export const isAdmin = (user: User): boolean => user.role === roles.findIndex((entry) => entry.uid === 'administrator');

export const isAuditor = (user: User): boolean => user.role === AUDITOR;

/** An auditor reads and never changes anything: every method but GET and HEAD is refused. */
export function checkReadOnly(user: User, method: string): void {
  if (isAuditor(user) && method !== 'GET' && method !== 'HEAD') throw forbidden();
}

/** The audit log is for administrators, and for auditors within their projects. */
export function checkAuditReader(user: User): void {
  if (!isAuditor(user)) checkAdmin(user);
}

/** The projects an auditor was added to, archived ones included. */
export async function auditorProjectIds(user: User): Promise<number[]> {
  const include = [{ model: Member, attributes: [], where: { userId: user.id } }];
  return (await Project.findAll({ attributes: ['id'], include, paranoid: false })).map((p) => p.id);
}

/** Legacy verifyAdmin: only the administrator role passes. */
export function checkAdmin(user: User): void {
  if (!isAdmin(user)) throw forbidden();
}

// Params-only read (legacy verifyProjectOwner and the attachment checks). Named route params are strings; Express
// types allow string[] for wildcard params only.
const paramFrom = (req: express.Request, name: string) => req.params[name] as string | undefined;

const query = (req: express.Request, name: string, required: string) => {
  const value = req.query[name];
  // A repeated key gives an array: refuse it, so the check and the handler can't see different IDs.
  if (value !== undefined && typeof value !== 'string') throw new HttpError(400, { error: required });
  return value;
};

/** Legacy `req.params[name] || req.query[name]`, 400 when absent. */
function valueFrom(req: express.Request, name: string, required = `${name} is required`): string {
  const value = query(req, name, required);
  const id = paramFrom(req, name) || value;
  if (!id) throw new HttpError(400, { error: required });
  return id;
}

// A present ID that is not an integer column value would reach Postgres and fail as a 500; answer like tsoa's
// ValidateError (this check runs before tsoa validates the parameters).
function numeric<T extends string | undefined>(id: T): T {
  if (id !== undefined && (!/^\d+$/.test(id) || Number(id) > 2147483647))
    throw new HttpError(400, { error: 'Invalid request' });
  return id;
}

const idFrom = (req: express.Request, name: string, required?: string) => numeric(valueFrom(req, name, required));

// Each role rule (legacy isDeveloper / isReporter / isVisible): one query for the project and the user's membership.
// A missing project fails the rule (403), it is not a 404.
async function hasRole(level: 'developer' | 'reporter' | 'visible', projectId: Id, user: User) {
  const userId = user.id;
  const project = (await Project.findOne({
    where: { id: projectId },
    include: [{ model: Member, where: { userId }, required: false }],
    // an archived project is closed to its team, but its auditors read on
    paranoid: !isAuditor(user),
  })) as ProjectWithMembers | null;
  if (!project) return false;
  // public status, ownership and the project role give an auditor nothing
  if (isAuditor(user)) return level === 'visible' && !!project.Members?.length;
  if (level === 'visible' && project.isPublic) return true;
  if (project.userId === userId) return true;
  const member = project.Members && project.Members[0];
  if (!member) return false;
  if (level === 'visible') return true;
  const allowed = level === 'developer' ? ['manager', 'developer'] : ['manager', 'developer', 'reporter'];
  return allowed.some((uid) => member.role === roleIndex(uid));
}

/**
 * The caller may see the project (public, owner or member; an auditor only as a member). A missing project fails, and so
 * does an archived one, except for its auditors.
 */
export async function canSeeProject(user: User, projectId: number): Promise<boolean> {
  return hasRole('visible', projectId, user);
}

/** The caller may change the project's cases and plans: owner, manager or developer. False for an archived project. */
export async function canEditProject(user: User, projectId: number): Promise<boolean> {
  return hasRole('developer', projectId, user);
}

// Legacy manager checks: owner, or a member with the manager role (separate member query).
async function isManager(project: Project, user: User) {
  if (isAuditor(user)) return false;
  const userId = user.id;
  if (project.userId === userId) return true;
  const member = await Member.findOne({ where: { userId, projectId: project.id } });
  return !!member && member.role === roleIndex('manager');
}

// Project ID lookups, each with the legacy 404 text.
async function projectOfFolder(req: express.Request) {
  const folder = await Folder.findByPk(idFrom(req, 'folderId'));
  const projectId = folder && folder.projectId;
  if (!projectId) throw new HttpError(404, 'failed to find projectId');
  return projectId;
}

// A deleted case (and its deleted folder) still resolves, so it stays readable in its runs; writes 404 in the services.
async function projectOfCase(req: express.Request) {
  const testCase = (await Case.findByPk(idFrom(req, 'caseId'), {
    paranoid: false,
    include: { model: Folder, paranoid: false },
  })) as (Case & { Folder?: Folder }) | null;
  const projectId = testCase && testCase.Folder && testCase.Folder.projectId;
  if (!projectId) throw new HttpError(404, 'failed to find projectId');
  return projectId;
}

async function projectOfRun(req: express.Request) {
  const run = await Run.findByPk(idFrom(req, 'runId'));
  const projectId = run && run.projectId;
  if (!projectId) throw new HttpError(404, 'failed to find projectId');
  return projectId;
}

async function projectOfPlan(req: express.Request) {
  const plan = await Plan.findByPk(idFrom(req, 'planId'));
  const projectId = plan && plan.projectId;
  if (!projectId) throw new HttpError(404, 'failed to find projectId');
  return projectId;
}

async function projectOfRunCase(runCaseId: Id) {
  const runCase = await RunCase.findByPk(runCaseId);
  const runId = runCase && runCase.runId;
  if (!runId) throw new HttpError(404, 'failed to find runId');
  const run = await Run.findByPk(runId);
  const projectId = run && run.projectId;
  if (!projectId) throw new HttpError(404, 'failed to find projectId');
  return projectId;
}

async function projectOfCommentable(req: express.Request) {
  const required = 'commentableType and commentableId are required';
  const commentableType = valueFrom(req, 'commentableType', required);
  const commentableId = valueFrom(req, 'commentableId', required);
  // Only run case and run case step comments exist in the app; other types are refused rather than left unchecked
  if (commentableType === 'RunCase') return projectOfRunCase(numeric(commentableId));
  if (commentableType !== 'RunCaseStep') throw new HttpError(400, { error: 'unsupported commentableType' });
  const step = await RunCaseStep.findByPk(numeric(commentableId));
  if (!step) throw new HttpError(404, 'failed to find runCaseId');
  return projectOfRunCase(step.runCaseId);
}

async function projectOfCaseAttachmentRow(caseAttachment: CaseAttachment | null) {
  const testCase = caseAttachment && (await Case.findByPk(caseAttachment.caseId, { paranoid: false }));
  const folder = testCase && (await Folder.findByPk(testCase.folderId, { paranoid: false }));
  return folder && folder.projectId;
}

const projectOfCaseAttachment = async (attachmentId?: string) =>
  projectOfCaseAttachmentRow(await CaseAttachment.findOne({ where: { attachmentId } }));

// A case attachment, else a run case attachment.
async function projectOfAnyAttachment(attachmentId?: string) {
  const caseAttachment = await CaseAttachment.findOne({ where: { attachmentId } });
  if (caseAttachment) return projectOfCaseAttachmentRow(caseAttachment);
  const runCaseAttachment = await RunCaseAttachment.findOne({ where: { attachmentId } });
  const runCase = runCaseAttachment && (await RunCase.findByPk(runCaseAttachment.runCaseId));
  const run = runCase && (await Run.findByPk(runCase.runId));
  return run && run.projectId;
}

type Rule = (req: express.Request, user: User) => Promise<boolean>;

const managerOfRun: Rule = async (req, user) => {
  const run = await Run.findByPk(idFrom(req, 'runId'));
  if (!run) throw new HttpError(404, 'Run not found');
  const project = await Project.findByPk(run.projectId);
  if (!project) throw new HttpError(404, 'Project not found');
  return isManager(project, user);
};

const byRole =
  (level: 'developer' | 'reporter' | 'visible', projectOf: (req: express.Request) => Promise<Id>): Rule =>
  async (req, user) =>
    hasRole(level, await projectOf(req), user);

const attachment =
  (level: 'developer' | 'visible', projectOf: (attachmentId?: string) => Promise<Id | null>): Rule =>
  async (req, user) => {
    const projectId = await projectOf(numeric(paramFrom(req, 'attachmentId')));
    if (!projectId) throw new HttpError(404, 'Attachment not found');
    return hasRole(level, projectId, user);
  };

const projectIdOf = async (req: express.Request) => idFrom(req, 'projectId');
const runCaseOf = (req: express.Request) => projectOfRunCase(idFrom(req, 'runCaseId'));

// One rule per legacy middleware function; a (level, source) pair missing here has no legacy check.
const RULES: Partial<Record<`${Level}:${Source}`, Rule>> = {
  'owner:projectId': async (req, user) => {
    const projectId = paramFrom(req, 'projectId');
    if (!projectId) throw new HttpError(400, { error: 'projectId is required' });
    const project = await Project.findByPk(numeric(projectId));
    if (!project) throw new HttpError(404, 'Project not found');
    return !isAuditor(user) && project.userId === user.id;
  },
  // the one rule that finds archived projects for the team; administrators too, because the owner may have left
  'restorer:projectId': async (req, user) => {
    const project = await Project.findByPk(idFrom(req, 'projectId'), { paranoid: false });
    if (!project) throw new HttpError(404, 'Project not found');
    return !isAuditor(user) && (project.userId === user.id || isAdmin(user));
  },
  'manager:projectId': async (req, user) => {
    const project = await Project.findByPk(idFrom(req, 'projectId'));
    if (!project) throw new HttpError(404, 'Project not found');
    return isManager(project, user);
  },
  'manager:runId': managerOfRun,
  // sign-off and reopen: the run's managers, or any administrator
  'signer:runId': async (req, user) => (await managerOfRun(req, user)) || isAdmin(user),
  'developer:projectId': byRole('developer', projectIdOf),
  'developer:folderId': byRole('developer', projectOfFolder),
  'developer:caseId': byRole('developer', projectOfCase),
  'developer:planId': byRole('developer', projectOfPlan),
  'developer:attachmentId': attachment('developer', projectOfCaseAttachment),
  'reporter:projectId': byRole('reporter', projectIdOf),
  'reporter:runId': byRole('reporter', projectOfRun),
  'reporter:runCaseId': byRole('reporter', runCaseOf),
  'reporter:commentable': byRole('reporter', projectOfCommentable),
  'visible:projectId': byRole('visible', projectIdOf),
  'visible:folderId': byRole('visible', projectOfFolder),
  'visible:caseId': byRole('visible', projectOfCase),
  'visible:runId': byRole('visible', projectOfRun),
  'visible:runCaseId': byRole('visible', runCaseOf),
  'visible:planId': byRole('visible', projectOfPlan),
  'visible:commentable': byRole('visible', projectOfCommentable),
  'visible:attachmentId': attachment('visible', projectOfAnyAttachment),
};

/**
 * Check that user may act on the project the request names, exactly as the legacy verifyProject* middleware did:
 * same ID source, lookups, 400/404 bodies, then 403 { error: 'Forbidden' }. An unsupported pair throws an Error.
 */
export async function checkProjectAccess(user: User, level: Level, source: Source, req: express.Request) {
  const rule = RULES[`${level}:${source}`];
  if (!rule) throw new Error(`no access check for ${level}:${source}`);
  if (!(await rule(req, user))) throw forbidden();
}
