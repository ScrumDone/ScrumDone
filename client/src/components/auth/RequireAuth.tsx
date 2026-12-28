import React, { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
    invalidateLocalAuthSession,
    isAuthSessionError,
    useCurrentUser,
} from '../../hooks/users/useCurrentUser';
import { useAuthUserName } from '../../lib/authSession';
import { authPrimaryButtonClassName } from './AuthFields';

type RequireAuthProps = {
    children: React.ReactNode;
};

const SessionScreen: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="flex min-h-screen items-center justify-center bg-[#F9FAFB] px-4 font-segoe-ui">
        <div className="flex w-full max-w-[420px] flex-col items-center gap-4 rounded-[16px] border border-[#E2E8F0] bg-white p-8 text-center shadow-[0_24px_60px_rgba(15,23,42,0.06)]">
            {children}
        </div>
    </div>
);

const RequireAuth: React.FC<RequireAuthProps> = ({ children }) => {
    const userName = useAuthUserName();
    const location = useLocation();
    const queryClient = useQueryClient();
    const { currentUser, isLoading, isFetching, isError, error, refetch } = useCurrentUser();
    const sessionExpired = isError && isAuthSessionError(error);
    const loginState = { from: location.pathname };

    useEffect(() => {
        if (!sessionExpired) return;
        invalidateLocalAuthSession(queryClient);
    }, [queryClient, sessionExpired]);

    if (!userName || sessionExpired) {
        return <Navigate to="/login" replace state={loginState} />;
    }

    if (isLoading || (isFetching && !currentUser && !isError)) {
        return (
            <SessionScreen>
                <p className="animate-pulse text-[14px] leading-5 text-[#64748B]" role="status">
                    Sprawdzanie sesji...
                </p>
            </SessionScreen>
        );
    }

    if (isError || !currentUser) {
        return (
            <SessionScreen>
                <p className="text-[14px] leading-5 text-[#e7000b]" role="alert">
                    Nie udało się potwierdzić sesji. Sprawdź połączenie i spróbuj ponownie.
                </p>
                <button
                    type="button"
                    className={authPrimaryButtonClassName}
                    onClick={() => void refetch()}
                    disabled={isFetching}
                >
                    {isFetching ? 'Sprawdzanie...' : 'Spróbuj ponownie'}
                </button>
            </SessionScreen>
        );
    }

    return <>{children}</>;
};

export default RequireAuth;
