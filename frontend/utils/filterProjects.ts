import type { ProjectType } from '@/types/project';

export type ProjectSort = 'updated' | 'name' | 'key';

export function filterProjects(
  projects: ProjectType[],
  { text, show, sort }: { text: string; show: 'all' | 'private' | 'public'; sort: ProjectSort }
): ProjectType[] {
  const term = text.trim().toLowerCase();
  return projects
    .filter((p) => show === 'all' || p.isPublic === (show === 'public'))
    .filter((p) => [p.name, p.key, p.detail].some((value) => (value ?? '').toLowerCase().includes(term)))
    .sort((a, b) =>
      sort === 'updated' ? Date.parse(b.updatedAt) - Date.parse(a.updatedAt) : a[sort].localeCompare(b[sort])
    );
}
