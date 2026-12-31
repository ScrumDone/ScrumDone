import { useCurrentUser } from './useCurrentUser';
import { useUserRoles } from './useUserRoles';

export function useIsAdmin() {
  const { currentUserId } = useCurrentUser();
  const { data: roles } = useUserRoles(currentUserId);
  return Boolean(roles?.some((role) => role.name === 'Admin'));
}
