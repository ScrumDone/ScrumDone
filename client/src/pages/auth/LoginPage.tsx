import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../../components/auth/AuthLayout';
import {
    AuthPasswordField,
    AuthTextField,
    authPrimaryButtonClassName,
    authTextLinkClassName,
} from '../../components/auth/AuthFields';
import { ApiError } from '../../api/client';
import { login } from '../../api/auth';
import { setAuthSession } from '../../lib/authSession';

type LoginLocationState = {
    passwordReset?: boolean;
    from?: string;
};

function redirectAfterLogin(from: string | undefined) {
    if (!from || from === '/login' || !from.startsWith('/') || from.startsWith('//')) {
        return '/';
    }
    return from;
}

const LoginPage: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [userName, setUserName] = useState('');
    const [password, setPassword] = useState('');
    const [rememberMe, setRememberMe] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(() => {
        const state = location.state as LoginLocationState | null;
        return state?.passwordReset
            ? 'Hasło zostało zmienione. Zaloguj się nowym hasłem.'
            : null;
    });

    useEffect(() => {
        const state = location.state as LoginLocationState | null;
        if (!state?.passwordReset) return;
        navigate(location.pathname, { replace: true, state: {} });
    }, [location.pathname, location.state, navigate]);

    return (
        <AuthLayout title="Zaloguj się" subtitle="Wróć do swojego workspace">
            <form
                className="flex w-full flex-col gap-5"
                noValidate
                onSubmit={async (event) => {
                    event.preventDefault();
                    if (isSubmitting) return;

                    setErrorMessage(null);
                    setSuccessMessage(null);

                    const trimmedUserName = userName.trim();
                    if (!trimmedUserName || !password) {
                        setErrorMessage('Podaj login i hasło.');
                        return;
                    }

                    setIsSubmitting(true);

                    try {
                        await login({
                            userName: trimmedUserName,
                            password,
                            rememberMe,
                        });
                        setAuthSession({ userName: trimmedUserName });
                        const state = location.state as LoginLocationState | null;
                        navigate(redirectAfterLogin(state?.from), { replace: true });
                    } catch (error) {
                        const message =
                            error instanceof ApiError ? error.message : 'Nie udało się zalogować.';
                        if (/incorrect username or password/i.test(message)) {
                            setErrorMessage('Nieprawidłowy login lub hasło.');
                        } else if (/account is blocked/i.test(message)) {
                            setErrorMessage('Twoje konto jest zablokowane. Skontaktuj się z administratorem.');
                        } else {
                            setErrorMessage(message);
                        }
                    } finally {
                        setIsSubmitting(false);
                    }
                }}
            >
                <AuthTextField
                    label="Login"
                    type="text"
                    name="userName"
                    autoComplete="username"
                    placeholder="nina.kowalska"
                    value={userName}
                    onChange={(event) => setUserName(event.target.value)}
                />
                <AuthPasswordField
                    label="Hasło"
                    name="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                />
                <div className="flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            name="remember"
                            checked={rememberMe}
                            onChange={(event) => setRememberMe(event.target.checked)}
                            className="size-[15px] shrink-0 rounded-[2px] border border-[#94A3B8] accent-[#00BFFF]"
                        />
                        <span className="text-[13px] leading-[19.5px] font-medium text-[#334155]">
                            Zapamiętaj mnie
                        </span>
                    </label>
                    <Link to="/forgot-password" className={authTextLinkClassName}>
                        Nie pamiętasz hasła?
                    </Link>
                </div>
                {successMessage && (
                    <p className="text-[13px] leading-[19.5px] text-[#15803d]" role="status">
                        {successMessage}
                    </p>
                )}
                {errorMessage && (
                    <p className="text-[13px] leading-[19.5px] text-[#e7000b]" role="alert">
                        {errorMessage}
                    </p>
                )}
                <button
                    type="submit"
                    className={`${authPrimaryButtonClassName} disabled:cursor-not-allowed disabled:opacity-60`}
                    disabled={isSubmitting}
                >
                    Zaloguj się
                </button>
            </form>
            <p className="text-center text-[13px] leading-[19.5px] font-normal text-[#64748B]">
                Nie masz konta? Poproś administratora o dostęp.
            </p>
        </AuthLayout>
    );
};

export default LoginPage;
