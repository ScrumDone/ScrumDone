import type { ReactElement, ReactNode } from 'react'
import { render, renderHook } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import App from '../App'
import AppErrorBoundary from '../components/common/AppErrorBoundary'
import Toaster from '../components/common/Toaster'
import { createQueryClient } from '../lib/queryClient'
import { setAuthSession } from '../lib/authSession'
import { respond } from './api'
import type { UserSummary } from '../types/user'

export const TEST_USER: UserSummary = { id: 'user-1', name: 'Anna Testowa' }

/** Klient zapytań jak w aplikacji, ale bez ponawiania – test błędu 500 nie czeka sekundy na retry. */
function createTestQueryClient() {
    const client = createQueryClient()
    const defaults = client.getDefaultOptions()
    client.setDefaultOptions({
        ...defaults,
        queries: { ...defaults.queries, retry: false },
        mutations: { ...defaults.mutations, retry: false },
    })
    return client
}

/** Pokazuje aktualny adres – testy przekierowań sprawdzają `screen.getByTestId('location')`. */
function LocationProbe() {
    const location = useLocation()
    return <div data-testid="location" hidden>{location.pathname + location.search}</div>
}

type RenderAppOptions = {
    /** Zalogowany użytkownik (sesja w localStorage + GET /api/users/current). null = niezalogowany. */
    user?: UserSummary | null
    /** Rola zalogowanego (GET /api/users/{id}/roles). Menu pokazuje „Firmy” i „Raporty” tylko adminowi i managerowi. */
    role?: 'Admin' | 'ProjectManager' | 'StandardUser'
}

/** Cała aplikacja (routing, RequireAuth, ErrorBoundary, toasty) otwarta pod podanym adresem. */
export function renderApp(path: string, { user = TEST_USER, role = 'ProjectManager' }: RenderAppOptions = {}) {
    if (user) {
        setAuthSession({ userName: 'anna.testowa' })
        respond('get', '/api/users/current', user)
        respond('get', `/api/users/${user.id}/roles`, [{ id: `r-${role}`, name: role }])
    }

    const queryClient = createTestQueryClient()
    const result = render(
        <MemoryRouter initialEntries={[path]}>
            <QueryClientProvider client={queryClient}>
                <AppErrorBoundary>
                    <App />
                </AppErrorBoundary>
                <Toaster />
                <LocationProbe />
            </QueryClientProvider>
        </MemoryRouter>,
    )

    return { ...result, queryClient, user: userEvent.setup() }
}

type RenderOptions = {
    /** Adres w routerze; `routePath` to wzorzec trasy (np. /projects/:projectId), gdy komponent czyta parametry. */
    path?: string
    routePath?: string
}

/** Pojedynczy komponent z tym, czego zwykle potrzebuje: React Query, routerem i toastami. */
export function renderWithProviders(ui: ReactElement, { path = '/', routePath }: RenderOptions = {}) {
    const queryClient = createTestQueryClient()
    const result = render(
        <MemoryRouter initialEntries={[path]}>
            <QueryClientProvider client={queryClient}>
                {routePath ? (
                    <Routes>
                        <Route path={routePath} element={ui} />
                    </Routes>
                ) : (
                    ui
                )}
                <Toaster />
                <LocationProbe />
            </QueryClientProvider>
        </MemoryRouter>,
    )

    return { ...result, queryClient, user: userEvent.setup() }
}

/** Sam hook, bez ekranu: React Query działa jak w aplikacji, a wynik jest w `result.current`. */
export function renderHookWithProviders<Result, Props>(callback: (props: Props) => Result, initialProps: Props) {
    const queryClient = createTestQueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    )
    return renderHook(callback, { initialProps, wrapper })
}
