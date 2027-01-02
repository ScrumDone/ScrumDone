import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, captureRequests, problem, respond } from '../../test/api'
import { renderApp, TEST_USER } from '../../test/render'
import { server } from '../../test/server'

const SESSION_KEY = 'scrumdone.auth.user'

describe('Sesja i dostęp do stron', () => {
    it('niezalogowany na chronionej stronie trafia na logowanie', () => {
        renderApp('/ustawienia', { user: null })

        expect(screen.getByTestId('location')).toHaveTextContent('/login')
        expect(screen.getByRole('heading', { name: 'Zaloguj się' })).toBeInTheDocument()
    })

    it('wygasła sesja: 401 przy sprawdzaniu sesji → /login i pusta sesja w localStorage', async () => {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ userName: 'anna' }))
        server.use(http.get(apiUrl('/api/users/current'), () => problem(401)))
        renderApp('/nie-istnieje', { user: null })

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
        expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    })

    it('błąd sieci przy sprawdzaniu sesji: komunikat i „Spróbuj ponownie” (bez wylogowania)', async () => {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ userName: 'anna' }))
        let calls = 0
        server.use(
            http.get(apiUrl('/api/users/current'), () => {
                calls++
                return calls === 1 ? problem(500) : HttpResponse.json(TEST_USER)
            }),
        )
        respond('get', `/api/users/${TEST_USER.id}/roles`, [])
        const { user } = renderApp('/nie-istnieje', { user: null })

        expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się potwierdzić sesji')
        await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))

        expect(await screen.findByText('Nie znaleziono strony')).toBeInTheDocument()
        expect(localStorage.getItem(SESSION_KEY)).not.toBeNull()
    })
})

describe('Wylogowanie', () => {
    it('wylogowanie: żądanie do API, wyczyszczona sesja, przejście na /login, a chroniona strona znów wymaga logowania', async () => {
        const requests = captureRequests('post', '/api/auth/logout')
        const { user, queryClient } = renderApp('/nie-istnieje')

        await user.click(await screen.findByRole('button', { name: 'Konto' }))
        await user.click(screen.getByRole('button', { name: 'Wyloguj' }))

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
        expect(requests).toHaveLength(1)
        expect(localStorage.getItem(SESSION_KEY)).toBeNull()
        // Dane zalogowanego użytkownika nie zostają w pamięci podręcznej.
        expect(queryClient.getQueryData(['users', 'current'])).toBeUndefined()
    })

    it('nieudane wylogowanie na serwerze: i tak kończy sesję w przeglądarce i pokazuje komunikat (toast)', async () => {
        server.use(http.post(apiUrl('/api/auth/logout'), () => problem(500)))
        const { user } = renderApp('/nie-istnieje')

        await user.click(await screen.findByRole('button', { name: 'Konto' }))
        await user.click(screen.getByRole('button', { name: 'Wyloguj' }))

        expect(await screen.findByText(/Nie udało się wylogować na serwerze/)).toBeInTheDocument()
        // Toast pojawia się tuż przed przejściem na /login, więc na adres trzeba poczekać.
        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
        expect(localStorage.getItem(SESSION_KEY)).toBeNull()
    })
})
