import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { apiUrl, captureRequests, problem, respond } from '../../test/api'
import {
    envelope,
    makeBurnupReport,
    makeCompletedReport,
    makePlanningReport,
    makeSavedReport,
    makeUserWorkload,
    makeVelocityReport,
    makeWorkloadReport,
    paged,
} from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import type { ReportProjectsAtRiskDto, SavedReportSummary } from '../../types/report'

const location = () => screen.getByTestId('location').textContent
const mockSaved = (report: SavedReportSummary, data: unknown) =>
    respond('get', `/api/reports/${report.id}`, { ...report, dataJson: JSON.stringify(data) })

describe('Zapisywanie raportu', () => {
    const LIVE = '/reports/TeamVelocity?projectId=p1&sprints=6'

    it('„Zapisz” wysyła id i nazwę raportu, a potem otwiera zapisaną wersję bez „Zapisz”', async () => {
        respond('get', '/api/reports/sprints-velocity/p1', envelope(makeVelocityReport(), 'r7'))
        const bodies = captureRequests('post', '/api/reports/save/r7')
        mockSaved(makeSavedReport({ id: 'r7', name: 'Tempo – maj' }), makeVelocityReport())
        const { user } = renderApp(`${LIVE}&name=${encodeURIComponent('Tempo – maj')}`)

        // Pierwszy test w pliku: start całej aplikacji bywa dłuższy niż domyślna sekunda.
        await user.click(await screen.findByRole('button', { name: 'Zapisz' }, { timeout: 5000 }))

        expect(await screen.findByText('Raport zapisany.')).toBeInTheDocument()
        expect(bodies).toEqual([{ name: 'Tempo – maj' }])
        await waitFor(() => expect(location()).toBe('/reports/saved/r7'))
        expect(await screen.findByText('Prognoza końca')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Zapisz' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Eksportuj' })).toBeEnabled()
    })

    it('bez własnej nazwy zapisuje nazwę typu, a za długą skraca do 50 znaków', async () => {
        respond('get', '/api/reports/sprints-velocity/p1', envelope(makeVelocityReport(), 'r7'))
        const bodies = captureRequests('post', '/api/reports/save/r7', () => problem(500))
        const first = renderApp(LIVE)
        await first.user.click(await screen.findByRole('button', { name: 'Zapisz' }))
        await waitFor(() => expect(bodies).toEqual([{ name: 'Tempo zespołu i prognoza' }]))
        first.unmount()

        const second = renderApp(`${LIVE}&name=${'a'.repeat(60)}`)
        await second.user.click(await screen.findByRole('button', { name: 'Zapisz' }))
        await waitFor(() => expect(bodies[1]).toEqual({ name: 'a'.repeat(50) }))
    })

    it('błąd zapisu: komunikat, raport zostaje i można spróbować ponownie', async () => {
        respond('get', '/api/reports/sprints-velocity/p1', envelope(makeVelocityReport(), 'r7'))
        respond('post', '/api/reports/save/r7', {}, 500)
        const { user } = renderApp(LIVE)

        await user.click(await screen.findByRole('button', { name: 'Zapisz' }))

        expect(await screen.findByText(/Nie udało się zapisać raportu/)).toBeInTheDocument()
        expect(location()).toBe(LIVE)
        expect(screen.getByRole('button', { name: 'Zapisz' })).toBeEnabled()
    })
})

describe('Zapisany raport', () => {
    const risks: ReportProjectsAtRiskDto = {
        generatedAt: '2026-05-20',
        summary: { atRisk: 1, watch: 0, onTrack: 0 },
        projects: [{
            projectId: 'p1', name: 'Sklep', hexColor: '#f00', startDate: '2026-04-01', plannedEndDate: '2026-06-01',
            timeElapsedPct: 80, workDonePct: 30, doneHours: 6, totalHours: 20, remainingHours: 14,
            forecastEndDate: '2026-07-10', delayDays: 39, status: 'AtRisk', unestimatedCount: 0,
        }],
    }

    it.each<{ type: SavedReportSummary['type']; data: unknown; visible: string }>([
        { type: 'Workload', data: makeWorkloadReport({ usersWorkloads: [makeUserWorkload('u1', 'Celina Lis')] }), visible: 'Celina Lis' },
        { type: 'Sprints', data: makePlanningReport(), visible: 'Zalecany zakres' },
        { type: 'SprintsVelocity', data: makeVelocityReport(), visible: 'Prognoza końca' },
        { type: 'Completed', data: makeCompletedReport([]), visible: 'Ukończone zadania' },
        { type: 'SprintBurnup', data: makeBurnupReport(), visible: 'Realizacja planu' },
        { type: 'ProjectsAtRisk', data: risks, visible: 'Sklep' },
    ])('$type: pokazuje zapisane dane, nazwę i autora', async ({ type, data, visible }) => {
        respond('get', '/api/projects', paged([]))
        mockSaved(makeSavedReport({ type, name: 'Moja nazwa', author: { id: 'u5', name: 'Bartek Nowak' } }), data)
        renderApp('/reports/saved/r1')

        expect(await screen.findByText(visible)).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'Moja nazwa' })).toBeInTheDocument()
        expect(screen.getByText(/Dane z 20\.05\.2026.*Bartek Nowak/)).toBeInTheDocument()
    })

    it('„Co zostało zrobione” dla jednej osoby pokazuje, czyje to zadania', async () => {
        const report = makeCompletedReport([])
        mockSaved(makeSavedReport({ type: 'Completed' }), {
            ...report, scope: { ...report.scope, userId: 'u2', userName: 'Celina Lis' },
        })
        renderApp('/reports/saved/r1')

        expect(await screen.findByText(/Celina Lis/)).toBeInTheDocument()
    })

    it('usunięty raport: komunikat zamiast błędu', async () => {
        respond('get', '/api/reports/r1', {}, 404)
        renderApp('/reports/saved/r1')

        expect(await screen.findByRole('heading', { name: 'Nie znaleziono raportu' })).toBeInTheDocument()
    })
})

describe('Lista zapisanych raportów', () => {
    // Kafelki „Szybki podgląd” są na tej samej stronie i mają własne zapytania.
    beforeEach(() => {
        respond('get', '/api/projects', paged([]))
        respond('get', '/api/reports/risks-report', envelope({ generatedAt: '2026-05-20', summary: { atRisk: 0, watch: 0, onTrack: 0 }, projects: [] }))
        respond('get', '/api/reports/completed-report', envelope(makeCompletedReport([])))
    })

    const MINE = makeSavedReport({ id: 'r1', name: 'Mój raport' })
    const OTHER = makeSavedReport({ id: 'r2', name: 'Raport Bartka', author: { id: 'u2', name: 'Bartek Nowak' } })

    it('nazwa z linkiem, autor i data, a „Usuń” tylko przy własnym', async () => {
        respond('get', '/api/reports/all', paged([MINE, OTHER]))
        renderApp('/reports')

        expect(await screen.findByRole('link', { name: 'Raport Bartka' })).toHaveAttribute('href', '/reports/saved/r2')
        expect(screen.getByText(/Bartek Nowak • 20\.05\.2026/)).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: 'Usuń raport Mój raport' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Usuń raport Raport Bartka' })).not.toBeInTheDocument()
    })

    it('usuwanie pyta o potwierdzenie: „Anuluj” nic nie wysyła, „Usuń” usuwa raport z listy', async () => {
        let items = [MINE, OTHER]
        let deleted = 0
        server.use(
            http.get(apiUrl('/api/reports/all'), () => HttpResponse.json(paged(items))),
            http.delete(apiUrl('/api/reports/r1'), () => {
                deleted += 1
                items = [OTHER]
                return new HttpResponse(null, { status: 200 })
            }),
        )
        const { user } = renderApp('/reports')

        await user.click(await screen.findByRole('button', { name: 'Usuń raport Mój raport' }))
        expect(screen.getByRole('dialog')).toHaveTextContent('Czy na pewno chcesz usunąć raport „Mój raport”?')
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Anuluj' }))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(deleted).toBe(0)

        await user.click(screen.getByRole('button', { name: 'Usuń raport Mój raport' }))
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Usuń' }))

        expect(await screen.findByText('Raport usunięty.')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('link', { name: 'Mój raport' })).not.toBeInTheDocument())
        expect(deleted).toBe(1)
    })

    it('błąd usuwania: komunikat, a raport zostaje na liście', async () => {
        respond('get', '/api/reports/all', paged([MINE]))
        respond('delete', '/api/reports/r1', {}, 500)
        const { user } = renderApp('/reports')

        await user.click(await screen.findByRole('button', { name: 'Usuń raport Mój raport' }))
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Usuń' }))

        expect(await screen.findByText(/Nie udało się usunąć raportu/)).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Mój raport' })).toBeInTheDocument()
    })

    it('usunięcie ostatniego raportu ze strony cofa na poprzednią', async () => {
        let removed = false
        server.use(
            http.get(apiUrl('/api/reports/all'), ({ request }) => {
                const page = Number(new URL(request.url).searchParams.get('page'))
                const total = { totalCount: removed ? 10 : 11, totalPages: removed ? 1 : 2, page }
                return HttpResponse.json(paged(page === 1 ? [OTHER] : removed ? [] : [MINE], total))
            }),
            http.delete(apiUrl('/api/reports/r1'), () => {
                removed = true
                return new HttpResponse(null, { status: 200 })
            }),
        )
        const { user } = renderApp('/reports')

        await user.click(await screen.findByRole('button', { name: 'Następna' }))
        await user.click(await screen.findByRole('button', { name: 'Usuń raport Mój raport' }))
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Usuń' }))

        expect(await screen.findByRole('link', { name: 'Raport Bartka' })).toBeInTheDocument()
    })

    it('brak raportów: podpowiedź, jak zapisać pierwszy', async () => {
        respond('get', '/api/reports/all', paged([]))
        renderApp('/reports')

        expect(await screen.findByText(/Nie ma jeszcze zapisanych raportów/)).toBeInTheDocument()
    })

    it('błąd wczytywania: „Spróbuj ponownie” pobiera listę jeszcze raz', async () => {
        let fail = true
        server.use(http.get(apiUrl('/api/reports/all'), () => (fail ? problem(500) : HttpResponse.json(paged([OTHER])))))
        const { user } = renderApp('/reports')

        await screen.findByText(/Nie udało się wczytać raportów/)
        fail = false
        await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))

        expect(await screen.findByRole('link', { name: 'Raport Bartka' })).toBeInTheDocument()
    })
})
