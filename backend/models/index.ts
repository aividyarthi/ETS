import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  ModelAttributes,
  ModelStatic,
} from 'sequelize';
import { sequelize } from '../db.js';

// Typed registry of every model. Model names, table names, columns and association aliases are part of the API:
// response JSON keys come from them.

const { INTEGER, STRING, TEXT, BOOLEAN } = DataTypes;
const int = (allowNull = false) => ({ type: INTEGER, allowNull });
// Explicit id: belongsToMany drops an implicit id from its through model, but these tables have one.
const id = { id: { type: INTEGER, allowNull: false, autoIncrement: true, primaryKey: true } };
const str = (allowNull = false) => ({ type: STRING, allowNull });
const text = (allowNull = false) => ({ type: TEXT, allowNull });

export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<number>;
  declare email: string;
  declare password: string;
  declare username: string;
  declare role: number;
  declare avatarPath: CreationOptional<string | null>;
  declare locale: string | null;
  declare isActive: CreationOptional<boolean>;
  declare tokenVersion: CreationOptional<number>;
  declare mustChangePassword: CreationOptional<boolean>;
  /** YYYY-MM-DD, the last day (UTC) an auditor has access; null for everyone else. */
  declare accessUntil: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Project extends Model<InferAttributes<Project>, InferCreationAttributes<Project>> {
  declare id: CreationOptional<number>;
  /** 2-3 capitals and digits, unique, archived projects included. */
  declare key: string;
  declare name: string;
  declare detail: string | null;
  declare isPublic: boolean;
  declare userId: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class Folder extends Model<InferAttributes<Folder>, InferCreationAttributes<Folder>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare detail: string | null;
  declare parentFolderId: number | null;
  declare projectId: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class Case extends Model<InferAttributes<Case>, InferCreationAttributes<Case>> {
  declare id: CreationOptional<number>;
  /** Counts from 1 in each project, see services/numbers.ts. */
  declare number: number;
  declare title: string;
  declare state: number;
  declare priority: number;
  declare type: number;
  declare automationStatus: number;
  declare description: string | null;
  declare template: number;
  declare preConditions: string | null;
  declare expectedResults: string | null;
  /** The case's key in the file it came from. Set by an import only. */
  declare externalId: CreationOptional<string | null>;
  declare importedAt: CreationOptional<Date | null>;
  declare folderId: number;
  declare ownerUserId: CreationOptional<number | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class Step extends Model<InferAttributes<Step>, InferCreationAttributes<Step>> {
  declare id: CreationOptional<number>;
  declare step: string;
  declare result: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class CaseStep extends Model<InferAttributes<CaseStep>, InferCreationAttributes<CaseStep>> {
  declare id: CreationOptional<number>;
  declare caseId: number;
  declare stepId: number;
  declare stepNo: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Attachment extends Model<InferAttributes<Attachment>, InferCreationAttributes<Attachment>> {
  declare id: CreationOptional<number>;
  declare title: string;
  declare detail: string | null;
  declare filename: string;
  /** Of the file as uploaded; null for a file uploaded before hashes were kept. */
  declare sha256: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class CaseAttachment extends Model<InferAttributes<CaseAttachment>, InferCreationAttributes<CaseAttachment>> {
  declare id: CreationOptional<number>;
  declare caseId: number;
  declare attachmentId: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Tags extends Model<InferAttributes<Tags>, InferCreationAttributes<Tags>> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare projectId: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class CaseTag extends Model<InferAttributes<CaseTag>, InferCreationAttributes<CaseTag>> {
  declare id: CreationOptional<number>;
  declare caseId: number;
  declare tagId: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Comment extends Model<InferAttributes<Comment>, InferCreationAttributes<Comment>> {
  declare id: CreationOptional<number>;
  declare commentableType: string;
  declare commentableId: number;
  declare userId: number | null;
  declare content: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Member extends Model<InferAttributes<Member>, InferCreationAttributes<Member>> {
  declare id: CreationOptional<number>;
  declare userId: number;
  declare projectId: number;
  declare role: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Run extends Model<InferAttributes<Run>, InferCreationAttributes<Run>> {
  declare id: CreationOptional<number>;
  /** Counts from 1 in each project, see services/numbers.ts. */
  declare number: number;
  declare name: string;
  declare configurations: string | null;
  declare description: string | null;
  declare state: number | null;
  declare projectId: number;
  declare planId: CreationOptional<number | null>;
  declare rerunOfRunId: CreationOptional<number | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class RunCase extends Model<InferAttributes<RunCase>, InferCreationAttributes<RunCase>> {
  declare id: CreationOptional<number>;
  declare runId: number;
  declare caseId: number;
  declare status: number;
  declare assigneeUserId: CreationOptional<number | null>;
  declare testedByUserId: CreationOptional<number | null>;
  declare testedAt: CreationOptional<Date | null>;
  declare statusFromSteps: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class RunCaseStep extends Model<InferAttributes<RunCaseStep>, InferCreationAttributes<RunCaseStep>> {
  declare id: CreationOptional<number>;
  declare runCaseId: number;
  declare stepId: number;
  declare stepNo: number;
  declare stepText: string | null;
  declare expectedText: string | null;
  declare status: CreationOptional<number>;
  declare testedByUserId: CreationOptional<number | null>;
  declare testedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export class RunCaseAttachment extends Model<
  InferAttributes<RunCaseAttachment>,
  InferCreationAttributes<RunCaseAttachment>
> {
  declare id: CreationOptional<number>;
  declare runCaseId: number;
  declare attachmentId: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export class Plan extends Model<InferAttributes<Plan>, InferCreationAttributes<Plan>> {
  declare id: CreationOptional<number>;
  /** Counts from 1 in each project, see services/numbers.ts. */
  declare number: number;
  declare projectId: number;
  declare title: string;
  declare description: string | null;
  declare createdByUserId: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

export type PlanQueryKind = 'list' | 'folders' | 'conditions';
export type PlanConditions = {
  priority?: number[];
  type?: number[];
  automationStatus?: number[];
  ownerUserId?: (number | null)[];
  tagIds?: number[];
  folderIds?: number[];
};

export class PlanQuery extends Model<InferAttributes<PlanQuery>, InferCreationAttributes<PlanQuery>> {
  declare id: CreationOptional<number>;
  declare planId: number;
  declare kind: PlanQueryKind;
  declare title: string;
  declare caseIds: CreationOptional<number[]>;
  declare folderIds: CreationOptional<number[]>;
  declare conditions: CreationOptional<PlanConditions>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

/** A personal key: an assistant that sends it acts as its owner. */
export class ApiKey extends Model<InferAttributes<ApiKey>, InferCreationAttributes<ApiKey>> {
  declare id: CreationOptional<number>;
  declare userId: number;
  declare name: string;
  /** The key's first characters, to recognise it by. */
  declare prefix: string;
  declare keyHash: string;
  declare tokenVersion: number;
  declare expiresAt: Date;
  declare lastUsedAt: Date | null;
  declare revokedAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

/** How the project matched its import columns last time; `settings` is an ImportSettings. */
export class CaseImportMapping extends Model<
  InferAttributes<CaseImportMapping>,
  InferCreationAttributes<CaseImportMapping>
> {
  declare id: CreationOptional<number>;
  declare projectId: number;
  declare settings: object;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

// One sign-off of a run: the frozen evidence and its hash. Fixed except one reopen (a trigger enforces it); never removed.
export class RunSignOff extends Model<InferAttributes<RunSignOff>, InferCreationAttributes<RunSignOff>> {
  declare id: CreationOptional<number>;
  declare runId: number;
  declare projectId: number;
  declare signedByUserId: number;
  declare signedByLabel: string;
  declare signedAt: Date;
  declare comment: string | null;
  declare payload: object;
  declare hash: string;
  declare reopenedByUserId: CreationOptional<number | null>;
  declare reopenedByLabel: CreationOptional<string | null>;
  declare reopenedAt: CreationOptional<Date | null>;
  declare reopenReason: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

// Append-only (the app role cannot UPDATE or DELETE it); written only by services/audit.ts.
export class AuditEvent extends Model<InferAttributes<AuditEvent>, InferCreationAttributes<AuditEvent>> {
  declare id: CreationOptional<string>; // BIGINT comes back as a string
  declare occurredAt: Date;
  declare actorType: string;
  declare actorId: number | null;
  declare actorLabel: string;
  declare action: string;
  declare entityType: string;
  declare entityId: number | null;
  declare projectId: number | null;
  declare before: Record<string, unknown> | null;
  declare after: Record<string, unknown> | null;
  declare requestId: string | null;
  declare ip: string | null;
  declare userAgent: string | null;
  declare prevHash: string;
  declare hash: string;
}

// id, createdAt and updatedAt are added by Sequelize. modelName is the name legacy sequelize.define() uses (CaseTag keeps 'caseTags'); the table names are fixed.
// paranoid: destroy() sets deletedAt and default queries hide the row, so evidence is never removed.
function init(
  model: ModelStatic<Model>,
  modelName: string,
  tableName: string,
  attributes: ModelAttributes<Model>,
  { underscored = false, paranoid = false } = {}
) {
  model.init(attributes, { sequelize, modelName, tableName, underscored, paranoid });
}
const paranoid = { paranoid: true };

init(User, 'User', 'users', {
  email: { type: STRING, allowNull: false, unique: true },
  password: str(),
  username: str(),
  role: int(),
  avatarPath: { type: STRING },
  locale: { type: STRING(20), allowNull: true },
  isActive: { type: BOOLEAN, allowNull: false, defaultValue: true },
  tokenVersion: { type: INTEGER, allowNull: false, defaultValue: 0 },
  mustChangePassword: { type: BOOLEAN, allowNull: false, defaultValue: false },
  accessUntil: { type: DataTypes.DATEONLY, allowNull: true },
}, { underscored: true });
init(Project, 'Project', 'projects', { key: { type: STRING(3), allowNull: false }, name: str(), detail: str(true), isPublic: { type: BOOLEAN, allowNull: false }, userId: int() }, paranoid);
init(Folder, 'Folder', 'folders', { name: str(), detail: str(true), parentFolderId: int(true), projectId: int() }, paranoid);
init(Case, 'Case', 'cases', {
  number: int(),
  title: str(), state: int(), priority: int(), type: int(), automationStatus: int(),
  description: text(true), template: int(), preConditions: text(true), expectedResults: text(true), folderId: int(),
  ownerUserId: int(true), externalId: text(true), importedAt: { type: DataTypes.DATE, allowNull: true },
}, paranoid);
init(Step, 'Step', 'steps', { step: text(), result: text() });
init(CaseStep, 'CaseStep', 'caseSteps', { ...id, caseId: int(), stepId: int(), stepNo: int() });
init(Attachment, 'Attachment', 'attachments', {
  title: str(), detail: str(true), filename: str(), sha256: { type: TEXT, allowNull: true },
}, paranoid);
init(CaseAttachment, 'CaseAttachment', 'caseAttachments', { ...id, caseId: int(), attachmentId: int() });
init(Tags, 'Tags', 'tags', { name: str(), projectId: int() });
init(CaseTag, 'caseTags', 'caseTags', { id: { type: INTEGER, autoIncrement: true, primaryKey: true }, caseId: int(), tagId: int() });
init(Comment, 'Comment', 'comments', {
  commentableType: str(), commentableId: int(), userId: int(true), content: { type: TEXT, allowNull: false },
});
init(Member, 'Member', 'members', { userId: int(), projectId: int(), role: int() });
init(Run, 'Run', 'runs', {
  number: int(),
  name: str(), configurations: str(true), description: str(true), state: int(true), projectId: int(),
  planId: { type: INTEGER, allowNull: true, defaultValue: null },
  rerunOfRunId: { type: INTEGER, allowNull: true, defaultValue: null },
}, paranoid);
init(RunCase, 'RunCase', 'runCases', {
  runId: int(), caseId: int(), status: int(), assigneeUserId: { type: INTEGER, allowNull: true, defaultValue: null },
  testedByUserId: { type: INTEGER, allowNull: true, defaultValue: null },
  testedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  statusFromSteps: { type: BOOLEAN, allowNull: false, defaultValue: false },
}, paranoid);
init(RunCaseStep, 'RunCaseStep', 'runCaseSteps', {
  runCaseId: int(), stepId: int(), stepNo: int(), stepText: { type: TEXT, allowNull: true },
  expectedText: { type: TEXT, allowNull: true }, status: { type: INTEGER, allowNull: false, defaultValue: 0 },
  testedByUserId: { type: INTEGER, allowNull: true, defaultValue: null },
  testedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
}, paranoid);
init(RunCaseAttachment, 'RunCaseAttachment', 'runCaseAttachments', { ...id, runCaseId: int(), attachmentId: int() });
init(Plan, 'Plan', 'plans', {
  number: int(),
  projectId: int(), title: { type: TEXT, allowNull: false }, description: { type: TEXT, allowNull: true },
  createdByUserId: int(true),
}, paranoid);
init(PlanQuery, 'PlanQuery', 'planQueries', {
  planId: int(), kind: { type: TEXT, allowNull: false }, title: { type: TEXT, allowNull: false },
  caseIds: { type: DataTypes.ARRAY(INTEGER), allowNull: false, defaultValue: [] },
  folderIds: { type: DataTypes.ARRAY(INTEGER), allowNull: false, defaultValue: [] },
  conditions: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
}, paranoid);
init(ApiKey, 'ApiKey', 'apiKeys', {
  userId: int(), name: text(), prefix: text(), keyHash: { type: TEXT, allowNull: false, unique: true }, tokenVersion: int(),
  expiresAt: { type: DataTypes.DATE, allowNull: false }, lastUsedAt: { type: DataTypes.DATE, allowNull: true },
  revokedAt: { type: DataTypes.DATE, allowNull: true },
});
init(CaseImportMapping, 'CaseImportMapping', 'caseImportMappings', {
  projectId: int(), settings: { type: DataTypes.JSONB, allowNull: false },
});
init(RunSignOff, 'RunSignOff', 'runSignOffs', {
  runId: int(), projectId: int(), signedByUserId: int(), signedByLabel: { type: TEXT, allowNull: false },
  signedAt: { type: DataTypes.DATE, allowNull: false }, comment: { type: TEXT, allowNull: true },
  payload: { type: DataTypes.JSONB, allowNull: false }, hash: { type: TEXT, allowNull: false },
  reopenedByUserId: { type: INTEGER, allowNull: true, defaultValue: null },
  reopenedByLabel: { type: TEXT, allowNull: true, defaultValue: null },
  reopenedAt: { type: DataTypes.DATE, allowNull: true, defaultValue: null },
  reopenReason: { type: TEXT, allowNull: true, defaultValue: null },
});

AuditEvent.init(
  {
    id: { type: DataTypes.BIGINT, autoIncrement: true, primaryKey: true },
    occurredAt: { type: DataTypes.DATE, allowNull: false },
    actorType: { type: TEXT, allowNull: false },
    actorId: int(true),
    actorLabel: { type: TEXT, allowNull: false },
    action: { type: TEXT, allowNull: false },
    entityType: { type: TEXT, allowNull: false },
    entityId: int(true),
    projectId: int(true),
    before: { type: DataTypes.JSONB, allowNull: true },
    after: { type: DataTypes.JSONB, allowNull: true },
    requestId: { type: TEXT, allowNull: true },
    ip: { type: TEXT, allowNull: true },
    userAgent: { type: TEXT, allowNull: true },
    prevHash: { type: TEXT, allowNull: false },
    hash: { type: TEXT, allowNull: false },
  },
  { sequelize, modelName: 'AuditEvent', tableName: 'auditEvents', timestamps: false }
);

// Associations: union of models/*.js `associate` and the ones routes/**/*.js add per request.
const cascade = 'CASCADE';

User.hasMany(Project, { foreignKey: 'userId' });
User.hasMany(Comment, { foreignKey: 'userId', onDelete: cascade });

ApiKey.belongsTo(User, { foreignKey: 'userId', onDelete: cascade });

Project.belongsTo(User, { foreignKey: 'userId', onDelete: cascade });
Project.hasMany(Folder, { foreignKey: 'projectId', onDelete: cascade });
Project.hasMany(Run, { foreignKey: 'projectId', onDelete: cascade });
Project.hasMany(Member, { foreignKey: 'projectId' });

Folder.belongsTo(Project, { foreignKey: 'projectId', onDelete: cascade });
Folder.hasMany(Case, { foreignKey: 'folderId' });

Case.belongsTo(Folder, { foreignKey: 'folderId', onDelete: cascade });
Case.belongsTo(User, { as: 'owner', foreignKey: 'ownerUserId', onDelete: 'SET NULL' });
Case.hasMany(RunCase, { foreignKey: 'caseId' });
Case.belongsToMany(Step, { through: CaseStep, foreignKey: 'caseId', otherKey: 'stepId' });
Step.belongsToMany(Case, { through: CaseStep, foreignKey: 'stepId', otherKey: 'caseId' });
Case.belongsToMany(Attachment, { through: CaseAttachment, foreignKey: 'caseId', otherKey: 'attachmentId' });
Attachment.belongsToMany(Case, { through: CaseAttachment, foreignKey: 'attachmentId', otherKey: 'caseId' });
Case.belongsToMany(Tags, { through: CaseTag, foreignKey: 'caseId', otherKey: 'tagId' });
Tags.belongsToMany(Case, { through: CaseTag, foreignKey: 'tagId', otherKey: 'caseId' });

CaseImportMapping.belongsTo(Project, { foreignKey: 'projectId', onDelete: cascade });
Case.hasMany(CaseStep, { foreignKey: 'caseId' });
CaseStep.belongsTo(Case, { foreignKey: 'caseId', onDelete: cascade });
CaseStep.belongsTo(Step, { foreignKey: 'stepId', onDelete: cascade });
CaseAttachment.belongsTo(Case, { foreignKey: 'caseId', onDelete: cascade });
CaseAttachment.belongsTo(Attachment, { foreignKey: 'attachmentId', onDelete: cascade });
CaseTag.belongsTo(Case, { foreignKey: 'caseId', onDelete: cascade });
CaseTag.belongsTo(Tags, { foreignKey: 'tagId', onDelete: cascade });
Tags.belongsTo(Project, { foreignKey: 'projectId', onDelete: cascade });

// Comment is polymorphic on commentableId, hence the aliases and no constraints.
Comment.belongsTo(RunCase, { foreignKey: 'commentableId', constraints: false, as: 'runCase' });
Comment.belongsTo(Run, { foreignKey: 'commentableId', constraints: false, as: 'run' });
Comment.belongsTo(Case, { foreignKey: 'commentableId', constraints: false, as: 'case' });
Comment.belongsTo(User, { foreignKey: 'userId', onDelete: 'SET NULL' });

Member.belongsTo(User, { foreignKey: 'userId', onDelete: cascade });
Member.belongsTo(Project, { foreignKey: 'projectId', onDelete: cascade });

Run.belongsTo(Project, { foreignKey: 'projectId', onDelete: cascade });
Run.hasMany(RunCase, { foreignKey: 'runId' });

RunCase.belongsTo(Run, { foreignKey: 'runId', onDelete: cascade });
RunCase.belongsTo(Case, { foreignKey: 'caseId', onDelete: cascade });
RunCase.hasMany(Comment, { foreignKey: 'commentableId', onDelete: cascade });
RunCase.belongsTo(User, { as: 'assignee', foreignKey: 'assigneeUserId', onDelete: 'SET NULL' });
RunCase.belongsTo(User, { as: 'testedBy', foreignKey: 'testedByUserId', onDelete: 'SET NULL' });
RunCase.hasMany(RunCaseStep, { foreignKey: 'runCaseId' });
RunCaseStep.belongsTo(RunCase, { foreignKey: 'runCaseId', onDelete: cascade });
RunCaseStep.belongsTo(User, { as: 'testedBy', foreignKey: 'testedByUserId', onDelete: 'SET NULL' });
RunCase.belongsToMany(Attachment, { through: RunCaseAttachment, foreignKey: 'runCaseId', otherKey: 'attachmentId' });
Attachment.belongsToMany(RunCase, { through: RunCaseAttachment, foreignKey: 'attachmentId', otherKey: 'runCaseId' });
RunCaseAttachment.belongsTo(RunCase, { foreignKey: 'runCaseId', onDelete: cascade });
RunCaseAttachment.belongsTo(Attachment, { foreignKey: 'attachmentId', onDelete: cascade });

Plan.belongsTo(Project, { foreignKey: 'projectId', onDelete: cascade });
Plan.hasMany(PlanQuery, { foreignKey: 'planId', onDelete: cascade });
Plan.hasMany(Run, { foreignKey: 'planId' });
Run.belongsTo(Plan, { foreignKey: 'planId', onDelete: 'SET NULL' });
PlanQuery.belongsTo(Plan, { foreignKey: 'planId', onDelete: cascade });

Run.hasMany(RunSignOff, { foreignKey: 'runId' });
RunSignOff.belongsTo(Run, { foreignKey: 'runId' });
