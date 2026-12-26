import { FolderType } from './folder';
import { RunType } from './run';

export type ProjectType = {
  id: number;
  key: string;
  keyLocked?: boolean; // only from fetchProject
  name: string;
  detail: string;
  isPublic: boolean;
  userId: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null; // set while archived
  Folders: FolderType[]; // additional property
  Runs: RunType[]; // additional property
};

export type ProjectDialogMessages = {
  project: string;
  projectName: string;
  projectKey: string;
  keyHint: string;
  keyRule: string;
  keyLocked: string;
  projectDetail: string;
  public: string;
  private: string;
  ifYouMakePublic: string;
  close: string;
  create: string;
  update: string;
  pleaseEnter: string;
};

export type ProjectsMessages = {
  projectList: string;
  newProject: string;
  id: string;
  publicity: string;
  public: string;
  private: string;
  key: string;
  name: string;
  detail: string;
  lastUpdate: string;
  noProjectsFound: string;
  archived: string;
  restore: string;
};

export type ProjectMessages = {
  toggleSidebar: string;
  home: string;
  testCases: string;
  testPlans: string;
  testRuns: string;
  members: string;
  settings: string;
};
