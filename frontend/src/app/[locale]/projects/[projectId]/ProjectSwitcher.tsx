'use client';
import { useContext, useEffect, useState } from 'react';
import { Autocomplete, AutocompleteItem } from '@heroui/react';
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
  const [projects, setProjects] = useState<ProjectType[]>([]);

  // again for each section, so a project renamed or made meanwhile shows up
  useEffect(() => {
    if (!jwt) return;
    let current = true;
    fetchProjects(jwt)
      .then((all: ProjectType[]) => current && setProjects(all))
      .catch((error: unknown) => logError('Error fetching projects', error));
    return () => {
      current = false;
    };
  }, [jwt, section]);

  return (
    <Autocomplete
      size="sm"
      variant="bordered"
      label={label}
      isClearable={false}
      isDisabled={projects.length === 0}
      defaultItems={projects}
      selectedKey={projects.some((p) => String(p.id) === projectId) ? projectId : null}
      onSelectionChange={(key) => {
        if (key === null || String(key) === projectId) return;
        const href = samePageOf(pathname, key);
        if (mayLeave(href)) router.push(href);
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
