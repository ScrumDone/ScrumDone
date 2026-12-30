import { screen, waitFor } from '@testing-library/react'
import { http } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, captureRequests, problem } from '../../test/api'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'

const INVITATION_ID = '3f2c6a1e-8b7d-4c2a-9e1f-0a1b2c3d4e5f'
const STRONG = 'Haslo123!'

describe('Rejestracja z zaproszenia', () => {
    const registerUrl = `/rejestracja/${INVITATION_ID}?token=abc`

    it('niekompletny link (brak tokenu albo złe id) – zamiast formularza komunikat', () => {
        renderApp(`/rejestracja/${INVITATION_ID}`, { user: null })
        expect(screen.getByText('Link jest niekompletny.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Utwórz konto' })).not.toBeInTheDocument()
    })

    it('walidacja: słabe hasło i różne hasła – błędy pod polami, bez wysyłania', async () => {
        const requests = captureRequests('post', `/api/auth/register/${INVITATION_ID}`)
        const { user } = renderApp(registerUrl, { user: null })

        await user.type(screen.getByLabelText('Imię i nazwisko'), 'Anna Nowak')
        await user.type(screen.getByLabelText('Hasło'), 'krotkie')
        await user.type(screen.getByLabelText('Powtórz hasło'), 'inne')
        await user.click(screen.getByRole('button', { name: 'Utwórz konto' }))

        expect(screen.getByText('Hasło nie spełnia wszystkich wymagań.')).toBeInTheDocument()
        expect(screen.getByText('Hasła nie są takie same.')).toBeInTheDocument()
        expect(requests).toHaveLength(0)
    })

    it('imię z samych spacji to brak imienia', async () => {
        const requests = captureRequests('post', `/api/auth/register/${INVITATION_ID}`)
        const { user } = renderApp(registerUrl, { user: null })

        await user.type(screen.getByLabelText('Imię i nazwisko'), '   ')
        await user.type(screen.getByLabelText('Hasło'), STRONG)
        await user.type(screen.getByLabelText('Powtórz hasło'), STRONG)
        await user.click(screen.getByRole('button', { name: 'Utwórz konto' }))

        expect(screen.getByText('Imię i nazwisko jest wymagane.')).toBeInTheDocument()
        expect(requests).toHaveLength(0)
    })

    it('poprawne dane: konto utworzone z tokenem z linku, przejście na logowanie', async () => {
        const requests = captureRequests('post', `/api/auth/register/${INVITATION_ID}`)
        const { user } = renderApp(registerUrl, { user: null })

        await user.type(screen.getByLabelText('Imię i nazwisko'), ' Anna Nowak ')
        await user.type(screen.getByLabelText('Hasło'), STRONG)
        await user.type(screen.getByLabelText('Powtórz hasło'), STRONG)
        await user.click(screen.getByRole('button', { name: 'Utwórz konto' }))

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'))
        expect(requests).toEqual([{ name: 'Anna Nowak', password: STRONG, token: 'abc' }])
    })

    it('wygasłe zaproszenie: polski komunikat z serwera', async () => {
        server.use(http.post(apiUrl(`/api/auth/register/${INVITATION_ID}`), () => problem(400, 'Invitation has expired.')))
        const { user } = renderApp(registerUrl, { user: null })

        await user.type(screen.getByLabelText('Imię i nazwisko'), 'Anna')
        await user.type(screen.getByLabelText('Hasło'), STRONG)
        await user.type(screen.getByLabelText('Powtórz hasło'), STRONG)
        await user.click(screen.getByRole('button', { name: 'Utwórz konto' }))

        expect(await screen.findByText('To zaproszenie wygasło.')).toBeInTheDocument()
    })
})

describe('Reset hasła', () => {
    const resetUrl = '/auth/reset-password?email=anna%40firma.pl&token=t0k3n'

    it('niezgodne hasła – błąd bez wysyłania', async () => {
        const requests = captureRequests('post', '/api/auth/reset-password')
        const { user } = renderApp(resetUrl, { user: null })

        await user.type(screen.getByLabelText('Nowe hasło'), STRONG)
        await user.type(screen.getByLabelText('Powtórz hasło'), `${STRONG}x`)
        await user.click(screen.getByRole('button', { name: 'Zapisz hasło' }))

        expect(screen.getByText('Hasła nie są takie same.')).toBeInTheDocument()
        expect(requests).toHaveLength(0)
    })

    it('nieważny token: „Link jest nieprawidłowy lub wygasł.”', async () => {
        server.use(http.post(apiUrl('/api/auth/reset-password'), () => problem(400, 'Token is invalid or has expired.')))
        const { user } = renderApp(resetUrl, { user: null })

        await user.type(screen.getByLabelText('Nowe hasło'), STRONG)
        await user.type(screen.getByLabelText('Powtórz hasło'), STRONG)
        await user.click(screen.getByRole('button', { name: 'Zapisz hasło' }))

        expect(await screen.findByText('Link jest nieprawidłowy lub wygasł.')).toBeInTheDocument()
    })

    it('udany reset: logowanie z komunikatem „Hasło zostało zmienione”', async () => {
        const requests = captureRequests('post', '/api/auth/reset-password')
        const { user } = renderApp(resetUrl, { user: null })

        await user.type(screen.getByLabelText('Nowe hasło'), STRONG)
        await user.type(screen.getByLabelText('Powtórz hasło'), STRONG)
        await user.click(screen.getByRole('button', { name: 'Zapisz hasło' }))

        expect(await screen.findByText('Hasło zostało zmienione. Zaloguj się nowym hasłem.')).toBeInTheDocument()
        expect(requests).toEqual([{ email: 'anna@firma.pl', token: 't0k3n', newPassword: STRONG }])
    })
})

describe('Nie pamiętasz hasła?', () => {
    it('zły e-mail: komunikat bez wysyłania', async () => {
        const requests = captureRequests('post', '/api/auth/forgot-password')
        const { user } = renderApp('/forgot-password', { user: null })

        await user.type(screen.getByLabelText('E-mail'), 'anna@')
        await user.click(screen.getByRole('button', { name: 'Wyślij link' }))

        expect(screen.getByText('Podaj poprawny adres e-mail.')).toBeInTheDocument()
        expect(requests).toHaveLength(0)
    })

    it('poprawny e-mail: komunikat, który nie zdradza, czy konto istnieje', async () => {
        const requests = captureRequests('post', '/api/auth/forgot-password')
        const { user } = renderApp('/forgot-password', { user: null })

        await user.type(screen.getByLabelText('E-mail'), ' anna@firma.pl ')
        await user.click(screen.getByRole('button', { name: 'Wyślij link' }))

        expect(await screen.findByRole('status')).toHaveTextContent('Jeśli konto z tym adresem istnieje, wysłaliśmy link do ustawienia nowego hasła.')
        expect(requests).toEqual([{ email: 'anna@firma.pl' }])
    })
})
