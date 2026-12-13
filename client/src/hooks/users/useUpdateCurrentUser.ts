import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateCurrentUser } from '../../api/users';
import type { UserUpdateDto } from '../../types/user';
import { CURRENT_USER_QUERY_KEY } from './useCurrentUser';

export function useUpdateCurrentUser() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (dto: UserUpdateDto) => updateCurrentUser(dto),
        onSuccess: (updated) => {
            queryClient.setQueryData(CURRENT_USER_QUERY_KEY, updated);
            void queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY });
        },
    });
}
