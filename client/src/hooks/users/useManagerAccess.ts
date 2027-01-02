import { useCurrentUser } from './useCurrentUser';
import { useUserRoles } from './useUserRoles';

const MANAGER_ROLES = ['Admin', 'ProjectManager'];
const ADMIN_ROLES = ['Admin'];

export type ManagerAccess = 'loading' | 'allowed' | 'denied';
/** `unknown` = nie udało się pobrać ról. */
export type AdminAccess = ManagerAccess | 'unknown';

function useRoleAccess(allowedRoles: string[]): AdminAccess {
  const { currentUserId } = useCurrentUser();
  // Menu jest na każdej stronie, więc bez staleTime role pobierałyby się przy każdym przejściu.
  const { data: roles, isError } = useUserRoles(currentUserId, { staleTime: 60_000 });

  if (roles) return roles.some((role) => allowedRoles.includes(role.name)) ? 'allowed' : 'denied';
  return isError ? 'unknown' : 'loading';
}

/**
 * Czy zalogowana osoba jest adminem lub managerem. Tylko im backend udostępnia firmy, raporty i edycję projektu.
 * Gdy ról nie udało się pobrać, nie blokujemy widoku: danych i tak pilnuje backend.
 */
export function useManagerAccess(): ManagerAccess {
  const access = useRoleAccess(MANAGER_ROLES);
  return access === 'unknown' ? 'allowed' : access;
}

/**
 * Czy zalogowana osoba jest adminem. Tylko jemu backend pozwala zapraszać, blokować i zmieniać role.
 * Przy `unknown` chowamy pozycję w menu, ale nie blokujemy strony: danych i tak pilnuje backend.
 */
export function useAdminAccess(): AdminAccess {
  return useRoleAccess(ADMIN_ROLES);
}
