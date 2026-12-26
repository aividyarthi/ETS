import { CaseType } from './case';

export type FolderType = {
  id: number;
  name: string;
  detail: string;
  projectId: number;
  parentFolderId: number | null;
  createdAt: string;
  updatedAt: string;
  caseCount?: number; // the folder's own live cases
  Cases: CaseType[]; // additional property
};

export type FoldersMessages = {
  folder: string;
  folders: string;
  newFolder: string;
  editFolder: string;
  deleteFolder: string;
  folderName: string;
  folderDetail: string;
  close: string;
  create: string;
  update: string;
  pleaseEnter: string;
  tooLong: string;
  delete: string;
  areYouSure: string;
  allTestCases: string;
};

export type TreeNodeData = {
  id: string;
  name: string;
  detail: string;
  parentFolderId: number | null;
  projectId: number;
  folderData: FolderType;
  caseCount?: number; // the folder's cases plus its subfolders'
  children?: TreeNodeData[];
};
