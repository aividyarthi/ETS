import type express from 'express';
import { Controller, Delete, Get, Post, Put, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Member, Project, User } from '../models/index.js';
import { memberRoles } from '../auth/settings.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/members.js';
import { lastSignIns, type LastSignIn } from '../services/stats.js';

/** A row of the members table. */
interface MemberRow {
  id: number;
  userId: number;
  projectId: number;
  role: number;
  createdAt: Date;
  updatedAt: Date;
}

/** The user fields a member list exposes. */
interface MemberUser {
  id: number;
  email: string;
  username: string;
  role: number;
  avatarPath: string | null;
  isActive: boolean;
}

interface MemberWithUser extends MemberRow {
  User: MemberUser;
}

/** The owner shown as a manager when includeOwner=true and they are not a member. */
interface OwnerRow {
  id: string;
  userId: number;
  projectId: number;
  role: number;
  User: MemberUser;
}

interface ProjectRole {
  projectId: number;
  isOwner: boolean;
  isMember: boolean;
  role: number;
}

const INTERNAL = 'Internal Server Error';
const userAttributes = ['id', 'email', 'username', 'role', 'avatarPath', 'isActive'];

@Route('members')
@Tags('members')
export class MembersController extends Controller {
  /** The caller's project roles: memberships, then owned projects (role 0). */
  @Get('check')
  @Security('jwt')
  public async checkRoles(@Request() req: express.Request): Promise<ProjectRole[]> {
    return guard(INTERNAL, async () => {
      const userId = (req.user as User).id;
      const members = await Member.findAll({ where: { userId } });
      const owned = await Project.findAll({ where: { userId } });
      return [
        ...members.map((m) => ({ projectId: m.projectId, isOwner: false, isMember: true, role: m.role })),
        ...owned.map((p) => ({ projectId: p.id, isOwner: true, isMember: true, role: 0 })),
      ];
    });
  }

  /** The newest sign-in of the project's owner and members; someone who never signed in is left out. */
  @Get('last-sign-in')
  @Security('jwt', ['manager:projectId'])
  public async lastSignIns(@Query() projectId: Id): Promise<LastSignIn[]> {
    return guard(INTERNAL, () => lastSignIns(projectId));
  }

  @Get()
  @Security('jwt', ['visible:projectId'])
  public async listMembers(
    @Query() projectId: Id,
    @Query() includeOwner?: string
  ): Promise<(MemberWithUser | OwnerRow)[]> {
    return guard(INTERNAL, async () => {
      const include = [{ model: User, attributes: userAttributes }];
      const members = (await Member.findAll({ where: { projectId }, include })) as unknown as MemberWithUser[];
      if (includeOwner !== 'true') return members;
      // paranoid: false finds an archived project; the access check decided who may see it
      const project = (await Project.findByPk(projectId, { include, paranoid: false })) as (Project & { User?: MemberUser }) | null;
      if (!project?.User || members.some((m) => m.userId === project.userId)) return members;
      const owner: OwnerRow = {
        id: `owner-${project.userId}`,
        userId: project.userId,
        projectId,
        role: memberRoles.findIndex((r) => r.uid === 'manager'),
        User: project.User,
      };
      return [owner, ...members];
    });
  }

  /** Add the user as a reporter. */
  @Post()
  @Security('jwt', ['manager:projectId'])
  public async addMember(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Query() userId?: Id
  ): Promise<MemberRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.addMember(ctx, userId, projectId)));
  }

  @Put()
  @Security('jwt', ['manager:projectId'])
  public async updateMember(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Query() userId?: Id,
    @Query() role?: number
  ): Promise<MemberRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updateMemberRole(ctx, userId, projectId, role)));
  }

  /** userId is a string so a non-integer gets the hand-written 400, as before. */
  @Delete()
  @Security('jwt', ['manager:projectId'])
  public async removeMember(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Query() userId?: string
  ): Promise<void> {
    return guard(INTERNAL, async () => {
      const userIdNum = Number(userId);
      if (!Number.isInteger(userIdNum) || userIdNum <= 0) throw new HttpError(400, { error: 'userId is required' });
      if (projectId <= 0) throw new HttpError(400, { error: 'projectId is required' });
      await inWrite(req, (ctx) => service.removeMember(ctx, userIdNum, projectId));
    });
  }
}
