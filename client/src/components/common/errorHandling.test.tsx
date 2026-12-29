import { act, screen, waitFor } from '@testing-library/react'
import { useQuery } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiGet } from '../../api/client'
import { apiUrl, problem } from '../../test/api'
import { renderApp, renderWithProviders } from '../../test/render'
import { server } from '../../test/server'
import ErrorBoundary from './ErrorBoundary'
import { ForbiddenState, NotFoundState } from './ErrorState'

function Bomb(): never {
    throw new Error('Awaria komponentu')
}

describe('ErrorBoundary', () => {
    beforeEach(() => {
        // React i ErrorBoundary wypisują złapany błąd w konsoli – w teście to oczekiwane, więc wyciszamy.
        vi.spyOn(console, 'error').mockImplementation(() => {})
    })
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('błąd renderowania pokazuje ekran awarii zamiast białej strony', () => {
        renderWithProviders(
            <ErrorBoundary fallback={(error) => <p role="alert">Fallback: {error.message}</p>}>
                <Bomb />
            </ErrorBoundary>,
        )

        expect(screen.getByRole('alert')).toHaveTextContent('Fallback: Awaria komponentu')
    })

    it('zmiana resetKey (w aplikacji: adresu strony) czyści błąd i rysuje dzieci od nowa', async () => {
        function Page() {
            const navigate = useNavigate()
            const [broken, setBroken] = useState(true)
            return (
                <>
                    <button type="button" onClick={() => { setBroken(false); navigate('/inna') }}>Przejdź</button>
                    <ErrorBoundary resetKey={broken} fallback={() => <p>Ekran awarii</p>}>
                        {broken ? <Bomb /> : <p>Strona działa</p>}
                    </ErrorBoundary>
                </>
            )
        }
        const { user } = renderWithProviders(<Page />)
        expect(screen.getByText('Ekran awarii')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Przejdź' }))

        expect(screen.getByText('Strona działa')).toBeInTheDocument()
    })

    it('ekran awarii całej aplikacji ma „Spróbuj ponownie”, „Odśwież stronę” i „Strona główna”', async () => {
        const { default: AppErrorBoundary } = await import('./AppErrorBoundary')
        renderWithProviders(
            <AppErrorBoundary>
                <Bomb />
            </AppErrorBoundary>,
        )

        expect(screen.getByRole('heading', { name: 'Coś poszło nie tak' })).toBeInTheDocument()
        for (const name of ['Spróbuj ponownie', 'Odśwież stronę', 'Strona główna']) {
            expect(screen.getByRole('button', { name })).toBeInTheDocument()
        }
    })
})

describe('Strony 404 i 403', () => {
    it('nieznany adres (dla zalogowanego) pokazuje 404 z menu aplikacji', async () => {
        renderApp('/projekty-ktorych-nie-ma')

        expect(await screen.findByRole('heading', { name: 'Nie znaleziono strony' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Konto' })).toBeInTheDocument()
    })

    it('/403 pokazuje „Brak dostępu”', async () => {
        renderApp('/403')
        expect(await screen.findByRole('heading', { name: 'Brak dostępu' })).toBeInTheDocument()
    })

    it('jedyny przycisk na 404 i 403 to „Strona główna” – prowadzi na /', async () => {
        for (const State of [NotFoundState, ForbiddenState]) {
            const { user, unmount } = renderWithProviders(<State />, { path: '/gdzies' })
            expect(screen.getAllByRole('button')).toHaveLength(1)

            await user.click(screen.getByRole('button', { name: 'Strona główna' }))
            expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
            unmount()
        }
    })
})

describe('Toast przy błędzie odświeżenia danych', () => {
    function Data() {
        const query = useQuery({ queryKey: ['dane'], queryFn: () => apiGet<{ value: string }>('/api/dane') })
        if (query.isError && !query.data) return <p>Stan błędu strony</p>
        return <p>{query.data?.value ?? 'Ładowanie'}</p>
    }

    it('pierwsze ładowanie się nie udało: strona pokazuje własny stan błędu, bez dodatkowego toastu', async () => {
        server.use(http.get(apiUrl('/api/dane'), () => problem(500)))
        renderWithProviders(<Data />)

        expect(await screen.findByText('Stan błędu strony')).toBeInTheDocument()
        expect(screen.queryByText(/Nie udało się odświeżyć danych/)).not.toBeInTheDocument()
    })

    it('dane już są na ekranie, a odświeżenie się nie udało: zostają stare dane + toast', async () => {
        let fail = false
        server.use(http.get(apiUrl('/api/dane'), () => (fail ? problem(500) : HttpResponse.json({ value: 'Stare dane' }))))
        const { queryClient } = renderWithProviders(<Data />)
        expect(await screen.findByText('Stare dane')).toBeInTheDocument()

        fail = true
        await act(() => queryClient.refetchQueries({ queryKey: ['dane'] }))

        expect(await screen.findByText('Nie udało się odświeżyć danych. Błąd serwera. Spróbuj ponownie za chwilę.')).toBeInTheDocument()
        expect(screen.getByText('Stare dane')).toBeInTheDocument()
    })
})

describe('Ustawienia: zmiana imienia', () => {
    it('zapis nowego imienia: wysyła PATCH i pokazuje potwierdzenie', async () => {
        const bodies: unknown[] = []
        server.use(
            http.patch(apiUrl('/api/users/current'), async ({ request }) => {
                bodies.push(await request.json())
                return HttpResponse.json({ id: 'user-1', name: 'Anna Nowa' })
            }),
        )
        const { user } = renderApp('/ustawienia')
        const input = await screen.findByLabelText('Imię')
        await waitFor(() => expect(input).toHaveValue('Anna Testowa'))
        // Bez zmian nie ma czego zapisać.
        expect(screen.getByRole('button', { name: 'Zapisz imię' })).toBeDisabled()

        await user.clear(input)
        await user.type(input, '  Anna Nowa ')
        await user.click(screen.getByRole('button', { name: 'Zapisz imię' }))

        expect(await screen.findByRole('status')).toHaveTextContent('Imię zostało zapisane.')
        expect(bodies).toEqual([{ name: 'Anna Nowa' }])
    })

    it('puste imię: błąd pod polem bez wysyłania', async () => {
        const { user } = renderApp('/ustawienia')
        const input = await screen.findByLabelText('Imię')
        await waitFor(() => expect(input).toHaveValue('Anna Testowa'))

        await user.clear(input)
        await user.type(input, '   ')
        await user.click(screen.getByRole('button', { name: 'Zapisz imię' }))

        expect(screen.getByText('Imię jest wymagane.')).toBeInTheDocument()
        expect(input).toHaveAttribute('aria-invalid', 'true')
    })

    it('błąd walidacji z serwera trafia pod pole, po polsku', async () => {
        server.use(
            http.patch(apiUrl('/api/users/current'), () =>
                problem(400, undefined, { Name: ["'Name' must be 50 characters or fewer."] }),
            ),
        )
        const { user } = renderApp('/ustawienia')
        const input = await screen.findByLabelText('Imię')
        await waitFor(() => expect(input).toHaveValue('Anna Testowa'))

        await user.type(input, 'x')
        await user.click(screen.getByRole('button', { name: 'Zapisz imię' }))

        expect(await screen.findByText('Imię może mieć najwyżej 50 znaków.')).toHaveAttribute('id', 'settings-name-error')
    })
})
