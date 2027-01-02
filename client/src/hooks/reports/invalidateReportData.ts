import type { QueryClient } from '@tanstack/react-query';
import { ALL_PROJECTS_QUERY_KEY } from '../projects/useAllProjects';

/**
 * Po zmianie zadania raporty i kafelki „Szybki podgląd” są nieaktualne.
 * Bez tego przez 30 s (staleTime) pokazywałyby liczby sprzed zmiany.
 */
export function invalidateReportData(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ['reports'] });
  queryClient.invalidateQueries({ queryKey: ALL_PROJECTS_QUERY_KEY });
}
