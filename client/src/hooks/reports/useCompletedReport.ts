import { useQuery } from '@tanstack/react-query';
import { getCompletedReport, type CompletedReportQuery } from '../../api/reports';

export type CompletedReportFilters = {
  /** Dzień w formacie yyyy-MM-dd albo pusty, gdy bez ograniczenia. */
  from: string;
  to: string;
  companyId: string;
  projectId: string;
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

/** Ukończone zadania z okresu, zawężone do firmy, projektu i osoby. */
export function useCompletedReport({ from, to, companyId, projectId, userId }: CompletedReportFilters) {
  const fromIso = from ? toIso(from, 'start') : undefined;
  const toIsoValue = to ? toIso(to, 'end') : undefined;
  const query: CompletedReportQuery = {
    ...(fromIso && { from: fromIso }),
    ...(toIsoValue && { to: toIsoValue }),
    ...(companyId && { companyId }),
    ...(projectId && { projectId }),
    ...(userId && { userId }),
  };

  return useQuery({
    queryKey: ['reports', 'completed', query],
    queryFn: () => getCompletedReport(query),
  });
}
