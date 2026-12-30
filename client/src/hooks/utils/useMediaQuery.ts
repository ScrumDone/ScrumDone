import { useSyncExternalStore } from 'react';

// Szerokość, od której kalendarz pokazuje siatkę zamiast listy dni (Tailwind md)
export const DESKTOP_CALENDAR_QUERY = '(min-width: 768px)';

// Niskie okno laptopa: nagłówek projektu domyślnie w trybie Kompaktowy
export const SHORT_VIEWPORT_QUERY = '(max-height: 799px)';

export {
  KANBAN_BOARD_QUERY,
  LIST_FOUR_COLUMNS_QUERY,
  PROJECT_FILES_TABLE_QUERY,
  REPORT_MODAL_SPLIT_QUERY,
  TASK_DETAILS_QUERY,
} from '../../constants/layout';

// true, gdy media query pasuje; aktualizuje się przy zmianie rozmiaru okna
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const mediaQuery = window.matchMedia(query);
      mediaQuery.addEventListener('change', onChange);
      return () => mediaQuery.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}
