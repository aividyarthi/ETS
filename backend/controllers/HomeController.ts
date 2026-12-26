import { Controller, Get, Path, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Case, Folder, Project, Run, RunCase } from '../models/index.js';

interface Timestamps {
  createdAt: Date;
  updatedAt: Date;
}

interface HomeCase extends Timestamps {
  id: number;
  number: number;
  title: string;
  state: number;
  priority: number;
  type: number;
  automationStatus: number;
  description: string | null;
  template: number;
  preConditions: string | null;
  expectedResults: string | null;
  folderId: number;
}

interface HomeFolder extends Timestamps {
  id: number;
  name: string;
  detail: string | null;
  parentFolderId: number | null;
  projectId: number;
  Cases: HomeCase[];
}

interface HomeRunCase extends Timestamps {
  id: number;
  runId: number;
  caseId: number;
  status: number;
  assigneeUserId: number | null;
}

interface HomeRun extends Timestamps {
  id: number;
  name: string;
  configurations: string | null;
  description: string | null;
  state: number | null;
  projectId: number;
  RunCases: HomeRunCase[];
}

/** A project with its folders (and their cases) and runs (and their run cases). */
interface Home extends Timestamps {
  id: number;
  name: string;
  detail: string | null;
  isPublic: boolean;
  userId: number;
  Folders: HomeFolder[];
  Runs: HomeRun[];
}

const INTERNAL = 'Internal Server Error';

@Route('home')
@Tags('home')
export class HomeController extends Controller {
  @Get('{projectId}')
  @Security('jwt', ['visible:projectId'])
  public async getHome(@Path() projectId: Id): Promise<Home> {
    return guard(INTERNAL, async () => {
      const project = await Project.findByPk(projectId, {
        include: [
          { model: Folder, include: [{ model: Case }] },
          { model: Run, include: [{ model: RunCase }] },
        ],
        // finds an archived project; the access check decided who may see it
        paranoid: false,
      });
      if (!project) throw new HttpError(404, 'Project not found');
      return project as unknown as Home;
    });
  }
}
