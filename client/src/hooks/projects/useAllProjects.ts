import { useQuery } from '@tanstack/react-query';
import { getProjects } from '../../api/projects';
import type { ProjectListItem } from '../../types/project';

/** Backend pozwala maksymalnie na 100 projektów na stronę. */
const PROJECTS_PAGE_LIMIT = 100;

export const ALL_PROJECTS_QUERY_KEY = ['projects', { limit: PROJECTS_PAGE_LIMIT, allPages: true }] as const;

async function getAllProjects(): Promise<ProjectListItem[]> {
  const firstPage = await getProjects({ page: 1, limit: PROJECTS_PAGE_LIMIT });
  const items = [...firstPage.items];

  for (let page = 2; page <= firstPage.totalPages; page += 1) {
    const nextPage = await getProjects({ page, limit: PROJECTS_PAGE_LIMIT });
    items.push(...nextPage.items);
  }

  return items;
}

/** Wszystkie projekty, także zarchiwizowane, ze wszystkich stron. */
export function useAllProjects() {
  return useQuery({
    queryKey: ALL_PROJECTS_QUERY_KEY,
    queryFn: getAllProjects,
  });
}
