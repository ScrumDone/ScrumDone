import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminUpdateUser, blockUser, setUserRoles } from '../../api/users';
import type { UserAddRolesDto, UserUpdateAsAdminDto } from '../../types/user';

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

export function useSetUserRoles() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, dto }: { id: string; dto: UserAddRolesDto }) => setUserRoles(id, dto),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['users'] });
        },
    });
}
