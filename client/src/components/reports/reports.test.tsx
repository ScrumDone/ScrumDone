import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiUrl, problem, respond } from '../../test/api'
import { makeProjectListItem, makeSprintSummary, makeUserWorkload, makeWorkloadReport, paged } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/server'
import type { ReportProjectsAtRiskDto } from '../../types/report'
import ProjectsAtRiskReport from './previews/ProjectsAtRiskReport'
import ReportGenerateModal from './ReportGenerateModal'

function mockGenerateModalData() {
    respond('get', '/api/projects', paged([makeProjectListItem({ id: 'p1', name: 'Sklep' })]))
    respond('get', '/api/reports/workload/p1', {
        generatedAt: '2026-05-20T10:00:00Z',
        capacityHours: 40,
        projectName: 'Sklep',
        projects: [],
        usersWorkloads: [],
    })
    respond('get', '/api/companies', paged([]))
    respond('get', '/api/users', paged([]))
}

const renderModal = () => renderWithProviders(<ReportGenerateModal onClose={vi.fn()} />, { path: '/reports' })

describe('Popup „Wygeneruj raport”', () => {
    it('każdy typ raportu pokazuje swoje pola wyboru', async () => {
        mockGenerateModalData()
        respond('get', '/api/projects/p1/sprints', paged([]))
        const { user } = renderModal()
        const type = screen.getByLabelText('Typ raportu')

        await user.selectOptions(type, 'ProjectPortfolio')
        expect(screen.getByText('Wszystkie aktywne projekty')).toBeInTheDocument()

        await user.selectOptions(type, 'TeamVelocity')
        expect(screen.getByLabelText('Projekt')).toBeInTheDocument()
        expect(screen.getByLabelText('Liczba ostatnich sprintów')).toBeInTheDocument()

        await user.selectOptions(type, 'SprintSummary')
        expect(screen.getByLabelText('Sprint')).toBeInTheDocument()

        await user.selectOptions(type, 'CompletedWork')
        expect(screen.getByLabelText('Od')).toBeInTheDocument()
        expect(screen.getByLabelText('Do')).toBeInTheDocument()
    })

    it('Enter generuje raport: przejście na stronę raportu z nazwą w adresie', async () => {
        mockGenerateModalData()
        const { user } = renderModal()

        await user.selectOptions(screen.getByLabelText('Typ raportu'), 'ProjectPortfolio')
        await user.type(screen.getByLabelText(/Nazwa/), 'Ryzyka – maj{Enter}')

        expect(screen.getByTestId('location')).toHaveTextContent('/reports/ProjectPortfolio?name=Ryzyka')
    })

    it('„Co zostało zrobione”: data „od” po „do” daje błąd i blokuje generowanie', async () => {
        mockGenerateModalData()
        const { user } = renderModal()

        await user.selectOptions(screen.getByLabelText('Typ raportu'), 'CompletedWork')
        await user.clear(screen.getByLabelText('Od'))
        await user.type(screen.getByLabelText('Od'), '2026-05-20')
        await user.clear(screen.getByLabelText('Do'))
        await user.type(screen.getByLabelText('Do'), '2026-05-01')

        expect(screen.getByText('Data „od” jest po dacie „do”.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Wygeneruj' })).toBeDisabled()
    })

    it('„Anuluj” zamyka okno', async () => {
        mockGenerateModalData()
        const onClose = vi.fn()
        const { user } = renderWithProviders(<ReportGenerateModal onClose={onClose} />)

        await user.click(screen.getByRole('button', { name: 'Anuluj' }))

        expect(onClose).toHaveBeenCalledTimes(1)
    })
})

describe('Popup „Wygeneruj raport” – wybór osób', () => {
    function mockPeople() {
        mockGenerateModalData()
        respond('get', '/api/reports/workload/p1', makeWorkloadReport({
            usersWorkloads: [makeUserWorkload('u1', 'Anna Testowa'), makeUserWorkload('u2', 'Bartek Nowak')],
        }))
    }
    const generate = () => screen.getByRole('button', { name: 'Wygeneruj' })

    it('domyślnie wszystkie osoby: w adresie nie ma userId', async () => {
        mockPeople()
        const { user } = renderModal()

        expect(await screen.findByText('Wszystkie osoby (2)')).toBeInTheDocument()
        await user.click(generate())

        expect(screen.getByTestId('location').textContent).toBe('/reports/TeamWorkload')
    })

    it('po odznaczeniu części osób do adresu trafiają tylko wybrane', async () => {
        mockPeople()
        const { user } = renderModal()

        await screen.findByText('Wszystkie osoby (2)')
        await user.click(screen.getByLabelText('Osoby'))
        await user.click(screen.getByRole('checkbox', { name: 'Anna Testowa' }))
        await user.click(generate())

        expect(screen.getByTestId('location').textContent).toBe('/reports/TeamWorkload?userId=u2')
    })

    it('nikt nie jest wybrany: „Wygeneruj” jest zablokowane', async () => {
        mockPeople()
        const { user } = renderModal()

        await screen.findByText('Wszystkie osoby (2)')
        await user.click(screen.getByLabelText('Osoby'))
        await user.click(screen.getByRole('button', { name: 'Odznacz wszystkie' }))

        expect(screen.getByText('Nie wybrano nikogo')).toBeInTheDocument()
        expect(generate()).toBeDisabled()
    })
})

describe('Popup „Wygeneruj raport” – projekt i sprint', () => {
    it('wybrany projekt i liczba sprintów trafiają do adresu', async () => {
        mockGenerateModalData()
        respond('get', '/api/projects', paged([
            makeProjectListItem({ id: 'p1', name: 'Sklep' }),
            makeProjectListItem({ id: 'p2', name: 'CRM' }),
        ]))
        respond('get', '/api/reports/workload/p2', makeWorkloadReport())
        const { user } = renderModal()

        await user.selectOptions(screen.getByLabelText('Typ raportu'), 'TeamVelocity')
        await screen.findByRole('option', { name: 'CRM' })
        await user.selectOptions(screen.getByLabelText('Projekt'), 'p2')
        await user.selectOptions(screen.getByLabelText('Liczba ostatnich sprintów'), '12')
        await user.click(screen.getByRole('button', { name: 'Wygeneruj' }))

        expect(screen.getByTestId('location').textContent).toBe('/reports/TeamVelocity?projectId=p2&sprints=12')
    })

    it('wybrany sprint trafia do adresu', async () => {
        mockGenerateModalData()
        respond('get', '/api/projects/p1/sprints', paged([
            makeSprintSummary({ id: 's1', name: 'Pierwszy', startDate: '2020-01-01T00:00:00Z', endDate: '2020-01-14T00:00:00Z' }),
            makeSprintSummary({ id: 's2', name: 'Drugi', startDate: '2020-01-15T00:00:00Z', endDate: '2020-01-28T00:00:00Z' }),
        ]))
        const { user } = renderModal()

        await user.selectOptions(screen.getByLabelText('Typ raportu'), 'SprintSummary')
        await screen.findByRole('option', { name: /Pierwszy/ })
        await user.selectOptions(screen.getByLabelText('Sprint'), 's1')
        await user.click(screen.getByRole('button', { name: 'Wygeneruj' }))

        expect(screen.getByTestId('location').textContent).toBe('/reports/SprintSummary?sprintId=s1')
    })

    it('projekt bez sprintów: komunikat na liście i zablokowane „Wygeneruj”', async () => {
        mockGenerateModalData()
        respond('get', '/api/projects/p1/sprints', paged([]))
        const { user } = renderModal()

        await user.selectOptions(screen.getByLabelText('Typ raportu'), 'SprintSummary')

        await waitFor(() => expect(screen.getByLabelText('Sprint')).toHaveTextContent('Brak rozpoczętych sprintów'))
        expect(screen.getByRole('button', { name: 'Wygeneruj' })).toBeDisabled()
    })
})

describe('Raport „Projekty zagrożone opóźnieniem”', () => {
    const report: ReportProjectsAtRiskDto = {
        generatedAt: '2026-05-20T10:00:00Z',
        summary: { atRisk: 1, watch: 0, onTrack: 1 },
        projects: [
            {
                projectId: 'p1', name: 'Sklep', hexColor: '#f00', startDate: '2026-04-01', plannedEndDate: '2026-06-01',
                timeElapsedPct: 80, workDonePct: 30, doneHours: 6, totalHours: 20, remainingHours: 14,
                forecastEndDate: '2026-07-10', delayDays: 39, status: 'AtRisk', unestimatedCount: 2,
            },
            {
                projectId: 'p2', name: 'CRM', hexColor: '#0f0', startDate: '2026-04-01', plannedEndDate: '2026-09-01',
                timeElapsedPct: 30, workDonePct: 40, doneHours: 8, totalHours: 20, remainingHours: 12,
                forecastEndDate: '2026-08-01', delayDays: 0, status: 'OnTrack', unestimatedCount: 0,
            },
        ],
    }

    it('dane z API są widoczne: liczniki statusów i każdy projekt', async () => {
        respond('get', '/api/reports/risks-report', report)
        renderWithProviders(<ProjectsAtRiskReport />)

        expect(await screen.findByText('Sklep')).toBeInTheDocument()
        expect(screen.getByText('CRM')).toBeInTheDocument()
        const atRiskKpi = screen.getByText('Zagrożone').parentElement!
        expect(within(atRiskKpi).getByText('1')).toBeInTheDocument()
    })

    it('ładowanie, potem błąd z „Spróbuj ponownie”, które pobiera raport jeszcze raz', async () => {
        let fail = true
        server.use(http.get(apiUrl('/api/reports/risks-report'), () => (fail ? problem(500) : HttpResponse.json(report))))
        const { user } = renderWithProviders(<ProjectsAtRiskReport />)

        expect(screen.getByRole('status')).toHaveTextContent('Ładowanie raportu...')
        expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się wczytać raportu.')

        fail = false
        await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
        expect(await screen.findByText('Sklep')).toBeInTheDocument()
    })

    it('brak aktywnych projektów: komunikat zamiast pustej tabeli', async () => {
        respond('get', '/api/reports/risks-report', { ...report, projects: [] })
        renderWithProviders(<ProjectsAtRiskReport />)

        expect(await screen.findByText('Nie ma żadnego aktywnego projektu.')).toBeInTheDocument()
    })
})
