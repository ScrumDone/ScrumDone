import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminUpdateUser, blockUser, setUserRoles, unblockUser } from '../../api/users';
import type { UserAddRolesDto, UserUpdateAsAdminDto } from '../../types/user';
import { userRolesQueryKey } from './useUserRoles';

export function useAdminUpdateUser() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, dto }: { id: string; dto: UserUpdateAsAdminDto }) => adminUpdateUser(id, dto),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['users'] });
        },
    });
}

export function useBlockUser() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => blockUser(id),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['users'] });
        },
    });
}

export function useUnblockUser() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (id: string) => unblockUser(id),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['users'] });
        },
    });
}

export function useSetUserRoles() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, dto }: { id: string; dto: UserAddRolesDto }) => setUserRoles(id, dto),
        onSuccess: (roles, { id }) => {
            // Serwer zwraca nowy zestaw ról – od razu w cache, żeby kolejne otwarcie modalu pokazało aktualny stan.
            queryClient.setQueryData(userRolesQueryKey(id), roles);
            void queryClient.invalidateQueries({ queryKey: ['users'] });
        },
    });
}
