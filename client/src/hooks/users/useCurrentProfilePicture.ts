import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteCurrentProfilePicture, getCurrentUser, uploadCurrentProfilePicture } from '../../api/users';
import { CURRENT_USER_QUERY_KEY } from './useCurrentUser';
import { primeProfilePictureCache } from '../../lib/profilePictureCache';

function invalidateUserQueries(queryClient: ReturnType<typeof useQueryClient>) {
    void queryClient.invalidateQueries({ queryKey: ['users'] });
}

export function useUploadCurrentProfilePicture() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (file: File) => uploadCurrentProfilePicture(file),
        onSuccess: (updated, file) => {
            if (updated.profilePictureUrl) {
                primeProfilePictureCache(updated.profilePictureUrl, file);
            }
            queryClient.setQueryData(CURRENT_USER_QUERY_KEY, updated);
            invalidateUserQueries(queryClient);
        },
    });
}

export function useDeleteCurrentProfilePicture() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: () => deleteCurrentProfilePicture(),
        onSuccess: async () => {
            const current = await getCurrentUser();
            queryClient.setQueryData(CURRENT_USER_QUERY_KEY, current);
            invalidateUserQueries(queryClient);
        },
    });
}
