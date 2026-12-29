import { useCallback, useEffect, useRef, useState } from 'react';

const storageKeyFor = (projectId: string) => `project-board-sprint:${projectId}`;

const readStoredSprintId = (projectId: string | undefined): string | null => {
  if (!projectId) return null;
  return sessionStorage.getItem(storageKeyFor(projectId)) || null;
};

export type BoardSprintList = {
  /** Undefined, dopóki projekt się nie załadował. */
  isScrum: boolean | undefined;
  sprintIds: readonly string[];
  updatedAt: number;
  isFetching: boolean;
  hasData: boolean;
  currentUpdatedAt: number;
  isCurrentFetching: boolean;
};

/**
 * Wybrany sprint tablicy projektu.
 * - wybór użytkownika → sessionStorage (przetrwa nawigację między kartami)
 * - brak wyboru → domyślny z backendu (GET /sprints/current)
 * - po zmianie Scrum ↔ Kanban zostaje, jeśli nadal jest na liście tego trybu;
 *   inaczej tablica przechodzi na bieżący sprint i nadpisuje sessionStorage
 */
export function useProjectBoardSprint(
  projectId: string | undefined,
  backendCurrentSprintId: string | null | undefined,
  list?: BoardSprintList,
) {
  // Wybór użytkownika zapamiętany razem z projektem, którego dotyczy.
  const [choice, setChoice] = useState<{ projectId: string | undefined; sprintId: string | null }>(() => ({
    projectId,
    sprintId: readStoredSprintId(projectId),
  }));

  // Wartość wyliczana w trakcie renderu zamiast kopiowania jej do stanu w useEffect:
  // inny projekt → jego zapisany wybór z sessionStorage; brak wyboru → bieżący sprint z backendu.
  const chosenSprintId = choice.projectId === projectId ? choice.sprintId : readStoredSprintId(projectId);
  const selectedSprintId = projectId ? (chosenSprintId ?? backendCurrentSprintId ?? null) : null;

  const observedMode = useRef<boolean | undefined>(undefined);
  const staleListUpdatedAt = useRef<number | null>(null);
  const staleCurrentUpdatedAt = useRef<number | null>(null);

  const setSelectedSprintId = useCallback(
    (sprintId: string) => {
      setChoice({ projectId, sprintId });
      if (projectId) {
        sessionStorage.setItem(storageKeyFor(projectId), sprintId);
      }
    },
    [projectId],
  );

  useEffect(() => {
    if (!list || list.isScrum === undefined) return;
    if (observedMode.current === list.isScrum) return;

    const previousMode = observedMode.current;
    observedMode.current = list.isScrum;
    if (previousMode === undefined) {
      if (!list.isFetching) return;
      staleListUpdatedAt.current = list.updatedAt;
      staleCurrentUpdatedAt.current = list.currentUpdatedAt;
      return;
    }

    staleListUpdatedAt.current = list.updatedAt;
    staleCurrentUpdatedAt.current = list.currentUpdatedAt;
  }, [list]);

  useEffect(() => {
    if (!projectId || !list || list.isScrum === undefined || !list.hasData) return;
    if (list.isFetching) return;

    const staleAt = staleListUpdatedAt.current;
    if (staleAt != null && list.updatedAt <= staleAt) return;

    const stored = readStoredSprintId(projectId);
    if (stored && list.sprintIds.includes(stored)) {
      staleListUpdatedAt.current = null;
      staleCurrentUpdatedAt.current = null;
      return;
    }

    if (!stored) {
      staleListUpdatedAt.current = null;
      staleCurrentUpdatedAt.current = null;
      return;
    }

    if (list.isCurrentFetching) return;
    const staleCurrentAt = staleCurrentUpdatedAt.current;
    if (staleCurrentAt != null && list.currentUpdatedAt <= staleCurrentAt) return;
    if (!backendCurrentSprintId) return;

    staleListUpdatedAt.current = null;
    staleCurrentUpdatedAt.current = null;
    // Świadomy wyjątek od reguły: to synchronizacja z zewnętrznym magazynem (sessionStorage) po dociągnięciu
    // listy sprintów z API – zapisany sprint nie należy do nowego trybu, więc nadpisujemy go bieżącym.
    // Zależy od czasu przyjścia odpowiedzi (refy „stale…”), więc nie da się tego policzyć w trakcie renderu.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSelectedSprintId(backendCurrentSprintId);
  }, [projectId, list, backendCurrentSprintId, setSelectedSprintId]);

  return { selectedSprintId, setSelectedSprintId };
}
