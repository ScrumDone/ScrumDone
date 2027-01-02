import { useCurrentUser } from './useCurrentUser';
import { useUserRoles } from './useUserRoles';

const MANAGER_ROLES = ['Admin', 'ProjectManager'];

export type ManagerAccess = 'loading' | 'allowed' | 'denied';

/**
 * Czy zalogowana osoba jest adminem lub managerem. Tylko im backend udostępnia firmy, raporty i edycję projektu.
 * Gdy ról nie udało się pobrać, nie blokujemy widoku: danych i tak pilnuje backend.
 */
export function useManagerAccess(): ManagerAccess {
  const { currentUserId } = useCurrentUser();
  // Menu jest na każdej stronie, więc bez staleTime role pobierałyby się przy każdym przejściu.
  const { data: roles, isError } = useUserRoles(currentUserId, { staleTime: 60_000 });

  if (roles) return roles.some((role) => MANAGER_ROLES.includes(role.name)) ? 'allowed' : 'denied';
  return isError ? 'allowed' : 'loading';
}
