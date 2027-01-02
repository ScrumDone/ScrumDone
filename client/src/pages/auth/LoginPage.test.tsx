import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, captureRequests, problem, respond } from '../../test/api'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'

const fillAndSubmit = async (user: ReturnType<typeof renderApp>['user'], login: string, password: string) => {
    if (login) await user.type(screen.getByLabelText('Login'), login)
    if (password) await user.type(screen.getByLabelText('Hasło'), password)
    await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
}

describe('Logowanie', () => {
    it('złe dane: wspólny komunikat „Nieprawidłowy login lub hasło.” (nie zdradza, które pole jest złe) i zostaje na /login', async () => {
        server.use(http.post(apiUrl('/api/auth/login'), () => problem(401, 'Incorrect username or password.')))
        const { user } = renderApp('/login', { user: null })

        await fillAndSubmit(user, 'anna', 'zle-haslo')

        expect(await screen.findByRole('alert')).toHaveTextContent('Nieprawidłowy login lub hasło.')
        expect(screen.getByTestId('location')).toHaveTextContent('/login')
        expect(localStorage.getItem('scrumdone.auth.user')).toBeNull()
    })

    it('puste pola: komunikat bez wysyłania żądania', async () => {
        const requests = captureRequests('post', '/api/auth/login')
        const { user } = renderApp('/login', { user: null })

        await user.click(screen.getByRole('button', { name: 'Zaloguj się' }))
        expect(screen.getByRole('alert')).toHaveTextContent('Podaj login i hasło.')

        // Sam login bez hasła – też nie wysyłamy.
        await fillAndSubmit(user, 'anna', '')
        expect(screen.getByRole('alert')).toHaveTextContent('Podaj login i hasło.')
        expect(requests).toHaveLength(0)
    })

    it('poprawne logowanie wraca na stronę, z której użytkownik został przekierowany', async () => {
        const requests = captureRequests('post', '/api/auth/login')
        server.use(http.get(apiUrl('/api/users/current'), () => HttpResponse.json({ id: 'u1', name: 'Anna' })))
        respond('get', '/api/users/u1/roles', [])
        // Niezalogowany wchodzi na nieistniejącą (ale chronioną) stronę → logowanie → po zalogowaniu wraca tam.
        const { user } = renderApp('/jakas-strona', { user: null })
        expect(screen.getByTestId('location')).toHaveTextContent('/login')

        await fillAndSubmit(user, '  anna  ', 'Haslo123!')

        expect(await screen.findByText('Nie znaleziono strony')).toBeInTheDocument()
        expect(screen.getByTestId('location')).toHaveTextContent('/jakas-strona')
        // Login wysyłany bez spacji z brzegów.
        expect(requests).toEqual([{ userName: 'anna', password: 'Haslo123!', rememberMe: false }])
    })

    it('bardzo długi login jest wysyłany w całości (frontend nie ucina ani nie blokuje)', async () => {
        const requests = captureRequests('post', '/api/auth/login', () => problem(401, 'Incorrect username or password.'))
        const { user } = renderApp('/login', { user: null })
        const longLogin = 'a'.repeat(300)

        await fillAndSubmit(user, longLogin, 'x')

        expect(await screen.findByRole('alert')).toHaveTextContent('Nieprawidłowy login lub hasło.')
        expect(requests).toEqual([{ userName: longLogin, password: 'x', rememberMe: false }])
    })

    it('w trakcie logowania przycisk jest zablokowany – drugi klik nie wysyła drugiego żądania', async () => {
        let calls = 0
        // Serwer odpowiada dopiero po drugim kliku, więc wynik nie zależy od szybkości komputera.
        let sendResponse = () => {}
        const responseReady = new Promise<void>((resolve) => { sendResponse = resolve })
        server.use(
            http.post(apiUrl('/api/auth/login'), async () => {
                calls++
                await responseReady
                return problem(401, 'Incorrect username or password.')
            }),
        )
        const { user } = renderApp('/login', { user: null })

        await fillAndSubmit(user, 'anna', 'haslo')
        const button = screen.getByRole('button', { name: 'Zaloguj się' })
        expect(button).toBeDisabled()
        await user.click(button)
        sendResponse()

        await screen.findByRole('alert')
        expect(button).toBeEnabled()
        expect(calls).toBe(1)
    })

    it('błąd serwera (500) pokazuje treść błędu zamiast „złego hasła”', async () => {
        server.use(http.post(apiUrl('/api/auth/login'), () => problem(500, 'Wystąpił błąd serwera.')))
        const { user } = renderApp('/login', { user: null })

        await fillAndSubmit(user, 'anna', 'haslo')

        expect(await screen.findByRole('alert')).toHaveTextContent('Wystąpił błąd serwera.')
    })

    it('brak połączenia z serwerem pokazuje komunikat', async () => {
        server.use(http.post(apiUrl('/api/auth/login'), () => HttpResponse.error()))
        const { user } = renderApp('/login', { user: null })

        await fillAndSubmit(user, 'anna', 'haslo')

        expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się zalogować.')
    })
})
