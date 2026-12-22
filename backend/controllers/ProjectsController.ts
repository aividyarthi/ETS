import type express from 'express';
import { Op } from 'sequelize';
import { Body, Controller, Delete, Get, Path, Post, Put, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { auditorProjectIds, isAuditor } from '../auth/access.js';
import { sequelize } from '../db.js';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Folder, Member, Project, type User } from '../models/index.js';
import { inWrite } from '../services/context.js';
import * as service from '../services/projects.js';
import type { ProjectFields } from '../services/projects.js';
import type { FolderRow } from './FoldersController.js';

/** A row of the projects table. */
interface ProjectRow {
  id: number;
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
}

type ProjectBody = ProjectFields;

const INTERNAL = 'Internal Server Error';

@Route('projects')
@Tags('projects')
export class ProjectsController extends Controller {
  /** Public, owned and member projects (an auditor: member projects); only owned ones with onlyUserProjects=true. */
  @Get()
  @Security('jwt')
  public async listProjects(
    @Request() req: express.Request,
    @Query() onlyUserProjects?: string
  ): Promise<ProjectRow[]> {
    return guard(INTERNAL, async () => {
      const user = req.user as User;
      const userId = user.id;
      if (onlyUserProjects === 'true') return Project.findAll({ where: { userId } });
      if (isAuditor(user)) return Project.findAll({ where: { id: await auditorProjectIds(user) } });
      return Project.findAll({
        include: [{ model: Member, attributes: [], where: { userId }, required: false }],
        where: {
          [Op.or]: [{ isPublic: true }, { userId }, sequelize.where(sequelize.col('Members.userId'), userId)],
        },
      });
    });
  }

  @Get('{projectId}')
  @Security('jwt', ['visible:projectId'])
  public async getProject(@Path() projectId: Id): Promise<ProjectWithFolders> {
    return guard(INTERNAL, async () => {
      const project = await Project.findByPk(projectId, { include: [{ model: Folder }] });
      if (!project) throw new HttpError(404, 'Project not found');
      return project as unknown as ProjectWithFolders;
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

  @Delete('{projectId}')
  @Security('jwt', ['owner:projectId'])
  public async deleteProject(@Request() req: express.Request, @Path() projectId: Id): Promise<void> {
    return guard(INTERNAL, () => inWrite(req, (ctx) => service.deleteProject(ctx, projectId)));
  }
}
