import { useState } from 'react';
import { useProjectSprints } from '../sprints/useProjectSprints';
import type { SprintSummary } from '../../types/sprint';

/**
 * Które sprinty pokazać na liście.
 * 'upcoming' – jeszcze się nie skończyły (trwające i zaplanowane), np. do planowania.
 * 'started' – już się zaczęły (trwające i zakończone), np. do podsumowania.
 */
export type SprintScope = 'upcoming' | 'started';

const isAfterNow = (date: string | null) => date !== null && new Date(date) > new Date();
const hasStarted = (sprint: SprintSummary) => sprint.startDate !== null && !isAfterNow(sprint.startDate);
const isPlanned = (sprint: SprintSummary) => isAfterNow(sprint.startDate);
const isOngoing = (sprint: SprintSummary) => hasStarted(sprint) && (sprint.endDate === null || isAfterNow(sprint.endDate));

/**
 * Wybór sprintu dla nowego raportu. Puste projectId wyłącza pobieranie.
 * 'upcoming': od najwcześniejszego, domyślnie najbliższy zaplanowany, a gdy go nie ma, trwający.
 * 'started': od najnowszego, domyślnie trwający, a gdy go nie ma, ostatni zakończony.
 */
export function useReportSprint(projectId: string, scope: SprintScope = 'upcoming') {
  const [selectedId, setSprintId] = useState<string | null>(null);
  const { data, isLoading, isError } = useProjectSprints(projectId, 1, 100);

  // API sortuje sprinty od najwcześniejszego.
  const all = data?.items ?? [];
  const sprints = scope === 'upcoming' ? all.filter((sprint) => isAfterNow(sprint.endDate)) : all.filter(hasStarted).reverse();
  const preferred = scope === 'upcoming' ? sprints.find(isPlanned) : sprints.find(isOngoing);
  // Po zmianie projektu poprzedniego wyboru nie ma na liście, więc wraca wybór domyślny.
  const selected = sprints.find((sprint) => sprint.id === selectedId) ?? preferred ?? sprints[0];

  return {
    scope,
    sprints: sprints.map((sprint) => ({ ...sprint, isOngoing: isOngoing(sprint) })),
    sprintId: selected?.id ?? '',
    setSprintId,
    isLoading,
    isError,
  };
}
