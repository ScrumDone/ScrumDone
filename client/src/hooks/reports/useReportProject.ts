import { useState } from 'react';
import { useProjects } from '../projects/useProjects';

/** Wspólne parametry, żeby lista wyboru i kolory projektów w raporcie korzystały z jednego zapytania. */
export const REPORT_PROJECTS_QUERY = { page: 1, limit: 100 };

/** Wybór projektu dla nowego raportu. Gdy nic nie wybrano, bierze pierwszy projekt z listy. */
export function useReportProject() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data, isLoading, isError } = useProjects(REPORT_PROJECTS_QUERY);
  const projects = data?.items ?? [];

  return {
    projects,
    projectId: selectedId ?? projects[0]?.id ?? '',
    setProjectId: setSelectedId,
    isLoading,
    isError,
  };
}
