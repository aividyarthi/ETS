'use client';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { logError } from '@/utils/errorHandler';
import { itemRef, type ItemKind } from '@/utils/itemRef';
import { fetchProject } from '@/utils/projectsControl';
import { TokenContext } from '@/utils/TokenProvider';

type Named = { key: string; name: string };
const none: Named = { key: '', name: '' };

const ProjectKeyContext = createContext<{
  project: Named;
  setProject: (project: Named) => void;
  home: { label: string; href: string }[];
}>({ project: none, setProject: () => {}, home: [] });

type Props = { projectId: string; projectsLabel: string; children: ReactNode };

/** The project's key and name, for the IDs and breadcrumbs on every page of the project. */
export default function ProjectKeyProvider({ projectId, projectsLabel, children }: Props) {
  // the token alone: the context is a new object on every page change, and refetching would blank every ID
  const jwt = useContext(TokenContext).token.access_token;
  const [project, setProject] = useState(none);

  useEffect(() => {
    if (!jwt) return;
    let current = true;
    setProject(none);
    fetchProject(jwt, Number(projectId))
      .then((answer) => current && setProject(answer))
      .catch((error: unknown) => logError('Error fetching project', error));
    return () => {
      current = false;
    };
  }, [jwt, projectId]);

  const home = [
    { label: projectsLabel, href: '/projects' },
    { label: project.name, href: `/projects/${projectId}/home` },
  ];
  return <ProjectKeyContext.Provider value={{ project, setProject, home }}>{children}</ProjectKeyContext.Provider>;
}

/** Settings calls this after an edit, so the next pages show the new key and name. */
export const useSetProject = () => useContext(ProjectKeyContext).setProject;

/** The name as it is now, also right after a rename; empty while loading. */
export const useProjectName = () => useContext(ProjectKeyContext).project.name;

/** Breadcrumbs of a page of the project: Projects / its name / the given page. */
export function useCrumbs(...pages: { label: string; href?: string }[]) {
  return [...useContext(ProjectKeyContext).home, ...pages];
}

export function useItemRef() {
  const { key } = useContext(ProjectKeyContext).project;
  return useCallback((kind: ItemKind, number: number) => itemRef(key, kind, number), [key]);
}
