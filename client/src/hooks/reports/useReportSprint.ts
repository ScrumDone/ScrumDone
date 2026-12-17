import { useState } from 'react';
import { useProjectSprints } from '../sprints/useProjectSprints';
import type { SprintSummary } from '../../types/sprint';

const isAfterNow = (date: string | null) => date !== null && new Date(date) > new Date();

/**
 * Wybór sprintu, który jeszcze się nie skończył. Domyślnie najbliższy zaplanowany, a gdy go nie ma, trwający.
 * Puste projectId wyłącza pobieranie.
 */
export function useReportSprint(projectId: string) {
  const [selectedId, setSprintId] = useState<string | null>(null);
  const { data, isLoading, isError } = useProjectSprints(projectId, 1, 100);

  // API sortuje sprinty od najwcześniejszego.
  const sprints = (data?.items ?? []).filter((sprint) => isAfterNow(sprint.endDate));
  const isPlanned = (sprint: SprintSummary) => isAfterNow(sprint.startDate);
  // Po zmianie projektu poprzedniego wyboru nie ma na liście, więc wraca wybór domyślny.
  const selected = sprints.find((sprint) => sprint.id === selectedId) ?? sprints.find(isPlanned) ?? sprints[0];

  return {
    sprints: sprints.map((sprint) => ({ ...sprint, isPlanned: isPlanned(sprint) })),
    sprintId: selected?.id ?? '',
    setSprintId,
    isLoading,
    isError,
  };
}
