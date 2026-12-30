import { screen, waitFor } from '@testing-library/react'
import { http } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, problem } from '../../test/api'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'

describe('Strona zadania – stany błędów', () => {
    it('zadanie nie istnieje (404): komunikat o złym linku, bez „Spróbuj ponownie”', async () => {
        server.use(http.get(apiUrl('/api/assignments/t404'), () => problem(404, 'Assignment not found.')))
        renderApp('/task/t404')

        expect(await screen.findByText('Link jest nieprawidłowy albo to zadanie już nie istnieje.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Spróbuj ponownie' })).not.toBeInTheDocument()
    })

    it('brak dostępu (403): strona „Brak dostępu” zamiast zadania', async () => {
        server.use(http.get(apiUrl('/api/assignments/t403'), () => problem(403)))
        renderApp('/task/t403')

        expect(await screen.findByRole('heading', { name: 'Brak dostępu' })).toBeInTheDocument()
        expect(screen.getByText(/Nie masz uprawnień do tego zadania/)).toBeInTheDocument()
    })

    it('błąd serwera: „Spróbuj ponownie” wysyła zapytanie jeszcze raz', async () => {
        let calls = 0
        server.use(
            http.get(apiUrl('/api/assignments/t500'), () => {
                calls++
                return problem(500)
            }),
        )
        const { user } = renderApp('/task/t500')

        // Strona sama ponawia raz (błąd serwera może być chwilowy), dopiero potem pokazuje błąd.
        const retry = await screen.findByRole('button', { name: 'Spróbuj ponownie' }, { timeout: 3000 })
        const callsBeforeRetry = calls
        await user.click(retry)

        await waitFor(() => expect(calls).toBeGreaterThan(callsBeforeRetry))
    })
})
