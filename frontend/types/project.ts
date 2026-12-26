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
  tooLong: string;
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
  star: string;
  starred: string;
  projectList: string;
  projects: string;
  folders: string;
  testCases: string;
  testRuns: string;
  openRuns: string;
  openCount: string;
  passRate: string;
  ofCases: string;
  people: string;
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
  welcome: string;
  searchProjects: string;
  all: string;
  view: string;
  showCards: string;
  showList: string;
  sortBy: string;
  sortUpdated: string;
  sortName: string;
  sortKey: string;
  profileSettings: string;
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

export type AdminNavMessages = { users: string; auditLog: string };

export type AccountNavMessages = { profile: string; password: string; language: string; assistantKeys: string };

/** Names of the sidebar links of every part of the app. */
export type SectionMessages = { project: ProjectMessages; admin: AdminNavMessages; account: AccountNavMessages };
