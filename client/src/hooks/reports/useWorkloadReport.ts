import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { getWorkloadReport } from '../../api/reports';
import type { ReportWorkloadDto } from '../../types/report';
import { useProjects } from '../projects/useProjects';
import { REPORT_PROJECTS_QUERY } from './useReportProject';

/** Raport obciążenia złożony z raportów wszystkich projektów. */
export type TeamWorkload = Pick<ReportWorkloadDto, 'capacityHours' | 'projects' | 'usersWorkloads'>;

/**
 * Łączy raporty projektów w jeden. Backend w każdym z nich podaje komplet godzin danej osoby, ze wszystkich projektów,
 * więc osobę z kilku raportów bierzemy raz i niczego nie sumujemy.
 */
function mergeReports(reports: ReportWorkloadDto[]): TeamWorkload | undefined {
  const [first] = reports;
  if (!first) return undefined;

  const people = new Map(reports.flatMap((report) => report.usersWorkloads).map((person) => [person.userSummary.id, person]));
  const projects = new Map(reports.flatMap((report) => report.projects).map((project) => [project.projectId, project]));

  return {
    capacityHours: first.capacityHours,
    projects: [...projects.values()],
    usersWorkloads: [...people.values()],
  };
}

function combineQueries(queries: UseQueryResult<ReportWorkloadDto>[]) {
  const reports = queries.flatMap((query) => query.data ?? []);
  const isComplete = reports.length === queries.length;

  return {
    // Bez części projektów raport pominąłby ludzi, więc pokazujemy go dopiero w całości.
    data: isComplete ? mergeReports(reports) : undefined,
    isLoading: queries.some((query) => query.isLoading),
    isError: !isComplete && queries.some((query) => query.isError),
    refetch: () => queries.filter((query) => query.isError).forEach((query) => void query.refetch()),
  };
}

/**
 * Obciążenie wszystkich osób ze wszystkich projektów.
 * Endpoint przyjmuje jeden projekt, więc leci jedno zapytanie na projekt z listy.
 */
export function useWorkloadReport({ enabled = true }: { enabled?: boolean } = {}) {
  const projectsQuery = useProjects(REPORT_PROJECTS_QUERY, { enabled });
  const projects = projectsQuery.data?.items ?? [];

  const reportsQuery = useQueries({
    queries: projects.map(({ id }) => ({
      queryKey: ['reports', 'workload', id],
      queryFn: () => getWorkloadReport(id),
      enabled,
    })),
    combine: combineQueries,
  });

  return {
    data: reportsQuery.data,
    /** Potrzebne do kolorów, których raport nie zawiera. */
    projects,
    isLoading: projectsQuery.isLoading || reportsQuery.isLoading,
    isError: projectsQuery.isError || reportsQuery.isError,
    refetch: () => {
      if (projectsQuery.isError) void projectsQuery.refetch();
      reportsQuery.refetch();
    },
  };
}
