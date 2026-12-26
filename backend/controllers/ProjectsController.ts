import type express from 'express';
import { Op } from 'sequelize';
import { Body, Controller, Delete, Get, Path, Post, Put, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { isAdmin, isAuditor } from '../auth/access.js';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Folder, Project, type User } from '../models/index.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/projects.js';
import type { ProjectFields } from '../services/projects.js';
import { setStar, starredProjects } from '../services/stars.js';
import { projectStats, type ProjectStats } from '../services/stats.js';
import type { FolderRow } from './FoldersController.js';

/** A row of the projects table. */
interface ProjectRow {
  id: number;
  key: string;
  name: string;
  detail: string | null;
  isPublic: boolean;
  userId: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

interface ProjectWithFolders extends ProjectRow {
  Folders: FolderRow[];
  /** The key can't change any more: the project has, or had, a case, plan or run. */
  keyLocked: boolean;
}

type ProjectBody = ProjectFields;

const INTERNAL = 'Internal Server Error';

@Route('projects')
@Tags('projects')
export class ProjectsController extends Controller {
  /**
   * Public, owned and member projects (an auditor: member projects); only owned ones with onlyUserProjects=true.
   * archived=true: the caller's own archived projects instead, or all of them for an administrator.
   */
  @Get()
  @Security('jwt')
  public async listProjects(
    @Request() req: express.Request,
    @Query() onlyUserProjects?: string,
    @Query() archived?: string
  ): Promise<ProjectRow[]> {
    return guard(INTERNAL, async () => {
      const user = req.user as User;
      const userId = user.id;
      if (archived === 'true') {
        if (isAuditor(user)) throw new HttpError(403, { error: 'Forbidden' });
        const own = isAdmin(user) ? {} : { userId };
        return Project.findAll({ where: { ...own, deletedAt: { [Op.ne]: null } }, paranoid: false });
      }
      if (onlyUserProjects === 'true') return Project.findAll({ where: { userId } });
      return service.visibleProjects(user);
    });
  }

  /**
   * The numbers beside the projects of the plain list: live cases, those whose last result is passed, runs and people.
   * With projectId only that project's, or nothing when the list doesn't show it.
   */
  @Get('stats')
  @Security('jwt')
  public async projectStats(@Request() req: express.Request, @Query() projectId?: Id): Promise<ProjectStats[]> {
    return guard(INTERNAL, () => projectStats(req.user as User, projectId));
  }

  /** The IDs of the projects the caller starred, of those in their list. */
  @Get('starred')
  @Security('jwt')
  public async starredProjects(@Request() req: express.Request): Promise<number[]> {
    return guard(INTERNAL, () => starredProjects(req.user as User));
  }

  @Get('{projectId}')
  @Security('jwt', ['visible:projectId'])
  public async getProject(@Path() projectId: Id): Promise<ProjectWithFolders> {
    return guard(INTERNAL, async () => {
      // paranoid: false finds an archived project; the access check decided who may see it
      const project = await Project.findByPk(projectId, { include: [{ model: Folder }], paranoid: false });
      if (!project) throw new HttpError(404, 'Project not found');
      const row = project.get({ plain: true }) as unknown as ProjectWithFolders;
      return { ...row, keyLocked: await service.isKeyLocked(project.id) };
    });
  }

  @Post()
  @Security('jwt')
  public async createProject(@Request() req: express.Request, @Body() body: ProjectBody): Promise<ProjectRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.createProject(ctx, (req.user as User).id, body)));
  }

  @Put('{projectId}')
  @Security('jwt', ['owner:projectId'])
  public async updateProject(
    @Request() req: express.Request,
    @Path() projectId: Id,
    @Body() body: ProjectBody
  ): Promise<ProjectRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.updateProject(ctx, projectId, body)));
  }

  /** Archives the project: hidden from the team, nothing destroyed, and restore brings it back. */
  @Delete('{projectId}')
  @Security('jwt', ['owner:projectId'])
  public async archiveProject(@Request() req: express.Request, @Path() projectId: Id): Promise<void> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.archiveProject(ctx, projectId)));
  }

  /** Stars the project for the caller alone; nobody else sees it. */
  @Put('{projectId}/star')
  @Security('jwt', ['visible:projectId'])
  public async starProject(@Request() req: express.Request, @Path() projectId: Id): Promise<void> {
    return guard(INTERNAL, () => setStar((req.user as User).id, projectId, true));
  }

  @Delete('{projectId}/star')
  @Security('jwt', ['visible:projectId'])
  public async unstarProject(@Request() req: express.Request, @Path() projectId: Id): Promise<void> {
    return guard(INTERNAL, () => setStar((req.user as User).id, projectId, false));
  }

  /** Brings an archived project back as it was. A live project is returned unchanged. */
  @Post('{projectId}/restore')
  @Security('jwt', ['restorer:projectId'])
  public async restoreProject(@Request() req: express.Request, @Path() projectId: Id): Promise<ProjectRow> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.restoreProject(ctx, projectId)));
  }
}
