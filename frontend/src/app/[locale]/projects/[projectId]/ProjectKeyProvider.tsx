'use client';
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { logError } from '@/utils/errorHandler';
import { itemRef, type ItemKind } from '@/utils/itemRef';
import { fetchProject } from '@/utils/projectsControl';
import { TokenContext } from '@/utils/TokenProvider';

const ProjectKeyContext = createContext<{ projectKey: string; setProjectKey: (key: string) => void }>({
  projectKey: '',
  setProjectKey: () => {},
});

/** The project's key, for the IDs on every page of the project. */
export default function ProjectKeyProvider({ projectId, children }: { projectId: string; children: ReactNode }) {
  const context = useContext(TokenContext);
  const [projectKey, setProjectKey] = useState('');

  useEffect(() => {
    if (!context.isSignedIn()) return;
    let current = true;
    setProjectKey('');
    fetchProject(context.token.access_token, Number(projectId))
      .then((project) => current && setProjectKey(project.key))
      .catch((error: unknown) => logError('Error fetching project key', error));
    return () => {
      current = false;
    };
  }, [context, projectId]);

  return <ProjectKeyContext.Provider value={{ projectKey, setProjectKey }}>{children}</ProjectKeyContext.Provider>;
}

/** Settings calls this after an edit, so the next pages show the new key. */
export const useSetProjectKey = () => useContext(ProjectKeyContext).setProjectKey;

export function useItemRef() {
  const { projectKey } = useContext(ProjectKeyContext);
  return useCallback((kind: ItemKind, number: number) => itemRef(projectKey, kind, number), [projectKey]);
}
