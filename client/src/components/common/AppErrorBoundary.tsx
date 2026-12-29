import React from 'react'
import { useLocation } from 'react-router-dom'
import ErrorBoundary from './ErrorBoundary'
import ErrorState from './ErrorState'
import { primaryButtonClass, secondaryButtonClass } from './errorStateStyles'

/**
 * Ekran awarii. Bez SideBar/TopBar – to one mogły rzucić błąd.
 * „Strona główna” i „Odśwież” przeładowują całą aplikację, żeby wyczyścić zepsuty stan w pamięci.
 */
const CrashScreen: React.FC<{ error: Error; onRetry: () => void }> = ({ error, onRetry }) => (
    <div className="min-h-screen w-full bg-[#F9FAFB] py-8 font-segoe-ui antialiased">
        <ErrorState
            code="!"
            title="Coś poszło nie tak"
            description="W aplikacji wystąpił nieoczekiwany błąd. Spróbuj ponownie albo odśwież stronę – twoje zapisane dane są bezpieczne."
        >
            <button type="button" onClick={onRetry} className={secondaryButtonClass}>
                Spróbuj ponownie
            </button>
            <button type="button" onClick={() => window.location.reload()} className={secondaryButtonClass}>
                Odśwież stronę
            </button>
            <button type="button" onClick={() => window.location.assign('/')} className={primaryButtonClass}>
                Strona główna
            </button>
        </ErrorState>

        {/* Szczegóły tylko w trybie deweloperskim – użytkownikowi nic nie mówią. */}
        {import.meta.env.DEV && (
            <details className="mx-auto mt-4 max-w-2xl rounded-xl border border-slate-200 bg-white p-4 text-left text-[13px] text-slate-600">
                <summary className="cursor-pointer font-medium text-slate-800">Szczegóły błędu (tylko dev)</summary>
                <pre className="mt-3 overflow-auto whitespace-pre-wrap break-words">{error.stack ?? error.message}</pre>
            </details>
        )}
    </div>
)

/** ErrorBoundary dla całej aplikacji. Zmiana adresu (np. klik w inną stronę) czyści błąd. */
const AppErrorBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { pathname } = useLocation()

    return (
        <ErrorBoundary resetKey={pathname} fallback={(error, reset) => <CrashScreen error={error} onRetry={reset} />}>
            {children}
        </ErrorBoundary>
    )
}

export default AppErrorBoundary
