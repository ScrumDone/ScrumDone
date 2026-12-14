import { useQuery } from '@tanstack/react-query';
import { getCurrentUser } from '../../api/users';
import { useAuthUserName } from '../../lib/authSession';

export const CURRENT_USER_QUERY_KEY = ['users', 'current'] as const;

export function getInitialsFromName(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return parts.map((part) => part.charAt(0)).join('').toUpperCase().slice(0, 2) || '??';
}

export function useCurrentUser() {
    const userName = useAuthUserName();

    const { data, isLoading, isError, error } = useQuery({
        queryKey: CURRENT_USER_QUERY_KEY,
        queryFn: getCurrentUser,
        enabled: !!userName,
        retry: false,
    });

    return {
        currentUser: data ?? null,
        currentUserId: data?.id ?? null,
        isLoading: !!userName && isLoading,
        isError,
        error,
    };
}
