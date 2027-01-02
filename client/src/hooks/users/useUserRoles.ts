import { useQuery } from '@tanstack/react-query';
import { getUserRoles } from '../../api/users';

/** Pod ['users', ...], więc odświeża się razem z listą użytkowników. */
export const userRolesQueryKey = (userId: string) => ['users', userId, 'roles'] as const;

/** Obecne role użytkownika (panel admina, modal „Role”). Brak userId = nic nie pobiera. */
export function useUserRoles(userId: string | null, { staleTime = 0 }: { staleTime?: number } = {}) {
  return useQuery({
    queryKey: userRolesQueryKey(userId ?? ''),
    queryFn: () => getUserRoles(userId!),
    enabled: !!userId,
    // Role mogą się zmienić w innej karcie albo przez innego admina – przy każdym otwarciu modalu pobieramy świeże.
    staleTime,
    // Modal sam pokazuje błąd pobrania ról – bez globalnego toastu.
    meta: { errorToast: false },
  });
}
