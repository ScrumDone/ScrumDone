import { useQuery, type QueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { getCurrentUser } from '../../api/users';
import { clearAuthSession, useAuthUserName } from '../../lib/authSession';
import { FILES_QUERY_KEY } from '../files/useFiles';
import { FILE_IMAGE_QUERY_KEY } from '../files/useFileImage';
import { clearProfilePictureCache } from '../../lib/profilePictureCache';

export const CURRENT_USER_QUERY_KEY = ['users', 'current'] as const;

export function getInitialsFromName(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return parts.map((part) => part.charAt(0)).join('').toUpperCase().slice(0, 2) || '??';
}

export function isAuthSessionError(error: unknown): boolean {
    return error instanceof ApiError && (error.status === 401 || error.status === 403);
}

export function invalidateLocalAuthSession(queryClient: QueryClient) {
    clearAuthSession();
    clearProfilePictureCache();
    queryClient.removeQueries({ queryKey: CURRENT_USER_QUERY_KEY });
    // Następna osoba w tej karcie nie może zobaczyć plików poprzedniej.
    queryClient.removeQueries({ queryKey: FILES_QUERY_KEY });
    queryClient.removeQueries({ queryKey: FILE_IMAGE_QUERY_KEY });
}

export function useCurrentUser() {
    const userName = useAuthUserName();

    const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
        queryKey: CURRENT_USER_QUERY_KEY,
        queryFn: getCurrentUser,
        enabled: !!userName,
        retry: false,
        staleTime: 60_000,
    });

    return {
        currentUser: data ?? null,
        currentUserId: data?.id ?? null,
        // Login z sesji, dopóki API nie odda imienia — nie pokazujemy mocka „Artur Nowak”.
        displayName: data?.name || userName,
        isLoading: !!userName && isLoading && !data,
        isFetching: !!userName && isFetching,
        isError,
        error,
        refetch,
    };
}
