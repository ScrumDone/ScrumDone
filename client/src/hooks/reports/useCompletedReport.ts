import { useQuery } from '@tanstack/react-query';
import { getCompletedReport, type CompletedReportQuery } from '../../api/reports';
import type { ReportCompletedDto } from '../../types/report';

export type CompletedReportFilters = {
  /** Dzień w formacie yyyy-MM-dd albo pusty, gdy bez ograniczenia. */
  from: string;
  to: string;
  companyId: string;
  projectId: string;
  /** Filtrowane na froncie, bo backend nie ma takiego parametru. */
  userId: string;
};

/** Data w lokalnej strefie jako yyyy-MM-dd (tak, jak chce <input type="date">). */
export function toDateInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Domyślnie bieżący miesiąc do dziś, bez zawężania. */
export function defaultCompletedFilters(): CompletedReportFilters {
  const today = new Date();
  return {
    from: toDateInput(new Date(today.getFullYear(), today.getMonth(), 1)),
    to: toDateInput(today),
    companyId: '',
    projectId: '',
    userId: '',
  };
}

/** Puste daty znaczą „bez ograniczenia”, więc złe jest tylko „od” po „do”. Format yyyy-MM-dd porównuje się jak tekst. */
export const isPeriodValid = ({ from, to }: CompletedReportFilters) => !from || !to || from <= to;

/** Lokalny początek albo koniec dnia jako ISO. Sama data dałaby północ i ucięła zadania ukończone w dniu „do”. */
function toIso(day: string, edge: 'start' | 'end') {
  const date = new Date(`${day}T00:00:00`);
  if (Number.isNaN(date.getTime())) return undefined;
  if (edge === 'end') date.setHours(23, 59, 59, 999);
  return date.toISOString();
}

/** Zostawia zadania przypisane do osoby i liczy od nowa sumy. Projekty bez jej zadań znikają. */
export function filterByPerson(report: ReportCompletedDto, userId: string): ReportCompletedDto {
  const projects = report.projects
    .map((project) => {
      const assignments = project.assignments.filter((a) => a.assignees.some((person) => person.id === userId));
      return {
        ...project,
        assignments,
        completedCount: assignments.length,
        estimateHours: assignments.reduce((sum, a) => sum + (a.timeEstimate ?? 0), 0),
      };
    })
    .filter((project) => project.completedCount > 0);

  return {
    ...report,
    projects,
    totals: {
      completedCount: projects.reduce((sum, p) => sum + p.completedCount, 0),
      estimateHours: projects.reduce((sum, p) => sum + p.estimateHours, 0),
      projectCount: projects.length,
    },
  };
}

/** Ukończone zadania z okresu, firmy i projektu z API, a osoby – odfiltrowane tutaj. */
export function useCompletedReport({ from, to, companyId, projectId, userId }: CompletedReportFilters) {
  const fromIso = from ? toIso(from, 'start') : undefined;
  const toIsoValue = to ? toIso(to, 'end') : undefined;
  const query: CompletedReportQuery = {
    ...(fromIso && { from: fromIso }),
    ...(toIsoValue && { to: toIsoValue }),
    ...(companyId && { companyId }),
    ...(projectId && { projectId }),
  };

  return useQuery({
    // Osoba nie jest w kluczu: zmiana osoby nie pobiera danych od nowa, tylko filtruje te same.
    queryKey: ['reports', 'completed', query],
    queryFn: () => getCompletedReport(query),
    select: (report) => (userId ? filterByPerson(report, userId) : report),
  });
}
