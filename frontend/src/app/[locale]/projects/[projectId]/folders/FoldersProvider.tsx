'use client';
import { createContext, ReactNode, useState } from 'react';
import { FolderType } from '@/types/folder';

type FoldersContextType = { folders: FolderType[]; setFolders: (folders: FolderType[]) => void };

/** The project's folders as the folder tree last loaded them, for the folder lists on the cases screen. */
export const FoldersContext = createContext<FoldersContextType>({ folders: [], setFolders: () => {} });

export default function FoldersProvider({ children }: { children: ReactNode }) {
  const [folders, setFolders] = useState<FolderType[]>([]);
  return <FoldersContext.Provider value={{ folders, setFolders }}>{children}</FoldersContext.Provider>;
}
