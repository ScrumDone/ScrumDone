import React from 'react'
import { useNavigate } from 'react-router-dom'
import { primaryButtonClass } from './errorStateStyles'

interface ErrorStateProps {
    /** Duży kod w kółku, np. „404”. */
    code: string
    title: string
    description: string
    /** Przyciski pod opisem. */
    children?: React.ReactNode
}

/** Wspólny wygląd stron błędów (404, 403, awaria). Ten sam styl co „zadanie niedostępne”. */
const ErrorState: React.FC<ErrorStateProps> = ({ code, title, description, children }) => (
    <section className="flex min-h-[calc(100vh-8.5rem)] items-center justify-center px-4">
        <div className="flex w-full max-w-2xl flex-col items-center rounded-2xl border border-scrumdone-blue-100 bg-white px-8 py-12 text-center sm:px-12">
            <div className="mb-8 flex h-40 w-40 items-center justify-center rounded-full bg-scrumdone-blue-200">
                <span className="font-segoe-ui text-[44px] font-semibold text-scrumdone-blue-main" aria-hidden="true">
                    {code}
                </span>
            </div>
            <h1 className="text-[28px] font-semibold text-slate-900">{title}</h1>
            <p className="mt-3 text-base leading-7 text-slate-500">{description}</p>
            {children && <div className="mt-9 flex flex-wrap items-center justify-center gap-4">{children}</div>}
        </div>
    </section>
)

/** Powrót na stronę główną. */
const HomeButton: React.FC = () => {
    const navigate = useNavigate()

    return (
        <button type="button" onClick={() => navigate('/')} className={primaryButtonClass}>
            Strona główna
        </button>
    )
}

export const NotFoundState: React.FC = () => (
    <ErrorState
        code="404"
        title="Nie znaleziono strony"
        description="Adres jest nieprawidłowy albo strona została przeniesiona."
    >
        <HomeButton />
    </ErrorState>
)

export const ForbiddenState: React.FC<{ description?: string }> = ({
    description = 'Nie masz uprawnień, żeby zobaczyć tę stronę. Jeśli to pomyłka, skontaktuj się z administratorem.',
}) => (
    <ErrorState code="403" title="Brak dostępu" description={description}>
        <HomeButton />
    </ErrorState>
)

export default ErrorState
