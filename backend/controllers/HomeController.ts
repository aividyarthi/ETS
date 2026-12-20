import { Controller, Get, Path, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Case, Folder, Project, Run, RunCase } from '../models/index.js';

@Route('home')
@Tags('home')
export class HomeController extends Controller {
  @Get('{projectId}')
  @Security('jwt', ['visible:projectId'])
  public async getHome(@Path() projectId: Id): Promise<object> {
    return guard('Internal Server Error', async () => {
      const project = await Project.findByPk(projectId, {
        include: [
          { model: Folder, include: [{ model: Case }] },
          { model: Run, include: [{ model: RunCase }] },
        ],
      });
      if (!project) throw new HttpError(404, 'Project not found');
      return project;
    });
  }
}
