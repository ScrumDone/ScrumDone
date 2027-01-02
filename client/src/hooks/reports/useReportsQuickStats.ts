import type { ProjectListItem } from '../../types/project';
import type { ReportCompletedDto } from '../../types/report';
import type { UserSummary } from '../../types/user';
import { isProjectFinished } from '../../utils/projectDisplay';
import { useAllProjects } from '../projects/useAllProjects';
import { defaultCompletedFilters, useCompletedReport } from './useCompletedReport';
import { useProjectsAtRiskReport } from './useProjectsAtRiskReport';

/** Dane jednego kafelka. Każdy ładuje się osobno, więc błąd jednego zapytania nie ukrywa reszty. */
export type QuickStat<T> = {
  /** Undefined, dopóki dane się ładują albo gdy nie udało się ich pobrać. */
  data: T | undefined;
  isError: boolean;
  retry: () => void;
};

/** Zarchiwizowany projekt z niedokończonymi zadaniami nie jest ani aktywny, ani zakończony. */
function countProjects(projects: ProjectListItem[]) {
  return {
    active: projects.filter((project) => project.isActive && !isProjectFinished(project)).length,
    finished: projects.filter(isProjectFinished).length,
  };
}

/**
 * Osoba z największą sumą estymat ukończonych zadań. Aplikacja nie mierzy czasu pracy, więc to najbliższe przybliżenie.
 * Zadanie kilku osób liczy się każdej w całości. Null, gdy nikt nie ma godzin.
 */
function findTopUser(report: ReportCompletedDto) {
  const byUser = new Map<string, { user: UserSummary; hours: number }>();

  for (const { assignees, timeEstimate } of report.projects.flatMap((project) => project.assignments)) {
    if (!timeEstimate) continue;
    for (const user of assignees) {
      byUser.set(user.id, { user, hours: (byUser.get(user.id)?.hours ?? 0) + timeEstimate });
    }
  }

  return [...byUser.values()].sort((a, b) => b.hours - a.hours || a.user.name.localeCompare(b.user.name, 'pl'))[0] ?? null;
}

/** Liczby do kafelków „Szybki podgląd”. Te same zapytania co w raportach, więc dzielą z nimi cache. */
export function useReportsQuickStats() {
  const projects = useAllProjects();
  const atRisk = useProjectsAtRiskReport();
  const completed = useCompletedReport(defaultCompletedFilters());

  const toStat = <T, R>(
    query: { data: T | undefined; isError: boolean; refetch: () => unknown },
    select: (data: T) => R,
  ): QuickStat<R> => ({
    data: query.data === undefined ? undefined : select(query.data),
    isError: query.isError,
    retry: () => void query.refetch(),
  });

  return {
    projects: toStat(projects, countProjects),
    atRiskProjects: toStat(atRisk, ({ data }) =>
      data.projects.filter((project) => project.status === 'AtRisk').map((project) => project.name),
    ),
    completedThisMonth: toStat(completed, ({ data }) => data.totals.completedCount),
    topUserThisMonth: toStat(completed, ({ data }) => findTopUser(data)),
  };
}
