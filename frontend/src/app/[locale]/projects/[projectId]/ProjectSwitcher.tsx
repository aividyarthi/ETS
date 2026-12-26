'use client';
import { useContext, useEffect, useState } from 'react';
import { Autocomplete, AutocompleteItem } from '@heroui/react';
import { useProjectName } from './ProjectKeyProvider';
import { usePathname, useRouter } from '@/src/i18n/routing';
import { logError } from '@/utils/errorHandler';
import { mayLeave } from '@/utils/formGuard';
import { fetchProjects } from '@/utils/projectsControl';
import { TokenContext } from '@/utils/TokenProvider';
import type { ProjectType } from '@/types/project';

/** The same section in another project; a detail page has no twin there, so it goes to its section's list. */
export const samePageOf = (pathname: string, projectId: number | string) =>
  `/projects/${projectId}/${pathname.split('/')[3] || 'home'}`;

export default function ProjectSwitcher({ projectId, label }: { projectId: string; label: string }) {
  const jwt = useContext(TokenContext).token.access_token;
  const router = useRouter();
  const pathname = usePathname();
  const section = samePageOf(pathname, projectId);
  const [refusals, setRefusals] = useState(0);
  const [projects, setProjects] = useState<ProjectType[]>([]);

  const name = useProjectName();

  // again for each section and after a rename, so a project renamed or made meanwhile shows up
  useEffect(() => {
    if (!jwt) return;
    let current = true;
    fetchProjects(jwt)
      .then((all: ProjectType[]) => current && setProjects(all))
      .catch((error: unknown) => logError('Error fetching projects', error));
    return () => {
      current = false;
    };
  }, [jwt, section, name]);

  return (
    <Autocomplete
      key={refusals} // a new box after "stay here", or it keeps the other project's name
      size="sm"
      variant="bordered"
      label={label}
      isClearable={false}
      isDisabled={projects.length === 0}
      // the box holds the present name: select it, so typing searches; a click places its caret after the focus event
      onFocus={(e) => {
        const input = e.target as HTMLInputElement;
        setTimeout(() => input.select());
      }}
      defaultItems={projects}
      selectedKey={projects.some((p) => String(p.id) === projectId) ? projectId : null}
      onSelectionChange={(key) => {
        if (key === null || String(key) === projectId) return;
        const href = samePageOf(pathname, key);
        if (mayLeave(href)) router.push(href);
        else setRefusals((n) => n + 1);
      }}
    >
      {(project) => (
        <AutocompleteItem key={String(project.id)} textValue={`${project.name} (${project.key})`}>
          <span className="block truncate" title={project.name}>
            {project.name}
          </span>
          <span className="text-xs text-default-500">{project.key}</span>
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}
