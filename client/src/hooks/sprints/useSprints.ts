import { useQuery } from '@tanstack/react-query';
import { getProjectSprints } from '../../api/sprints';
import type { PagedResult } from '../../types/api';
import type { SprintSummary } from '../../types/sprint';

/** Backend pozwala maksymalnie na 100 sprintów na stronę. */
const SPRINTS_PAGE_LIMIT = 100;

async function getAllProjectSprints(projectId: string): Promise<PagedResult<SprintSummary>> {
  const firstPage = await getProjectSprints(projectId, { page: 1, limit: SPRINTS_PAGE_LIMIT });

  if (!firstPage.hasNextPage) {
    return firstPage;
  }

  const items = [...firstPage.items];
  for (let page = 2; page <= firstPage.totalPages; page += 1) {
    const nextPage = await getProjectSprints(projectId, { page, limit: SPRINTS_PAGE_LIMIT });
    items.push(...nextPage.items);
  }

  return {
    ...firstPage,
    items,
    page: 1,
    pageSize: items.length,
    hasNextPage: false,
    hasPreviousPage: false,
  };
}

export function useSprints(projectId: string) {
  return useQuery({
    queryKey: ['sprints', projectId, { limit: SPRINTS_PAGE_LIMIT, allPages: true }],
    queryFn: () => getAllProjectSprints(projectId),
    enabled: !!projectId, // Zapytanie wykona się tylko, gdy mamy projectId
  });
}
