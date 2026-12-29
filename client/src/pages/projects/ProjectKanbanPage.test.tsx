import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiUrl, problem, respond } from '../../test/api'
import {
    makeAssignment,
    makeProjectDetail,
    makeSprintSummary,
    paged,
    PRIORITIES,
    PRIORITY_HIGH,
    PRIORITY_LOW,
    STATUS_DONE,
    STATUS_IN_PROGRESS,
    STATUS_TODO,
    STATUSES,
} from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import type { Assignment } from '../../types/assignment'

const SPRINT = makeSprintSummary({ id: 'sprint-1', name: 'Sprint 1' })

/**
 * Tablica projektu z małym „backendem”: GET /api/assignments filtruje zadania po parametrach z adresu
 * (statusIds, priorityIds) tak jak prawdziwe API. Dzięki temu test filtra sprawdza, czy ekran wysyła właściwy filtr.
 */
function mockKanban(tasks: Assignment[]) {
    respond('get', '/api/projects/project-1', makeProjectDetail({ sprints: [SPRINT] }))
    respond('get', '/api/projects/project-1/sprints', paged([SPRINT]))
    respond('get', '/api/projects/project-1/sprints/current', { ...SPRINT, assignments: [] })
    respond('get', '/api/projects/project-1/assignment-labels', [])
    respond('get', '/api/assignments/statuses', STATUSES)
    respond('get', '/api/assignments/priorities', PRIORITIES)
    respond('get', '/api/users', paged([]))
    respond('get', '/api/companies', paged([]))
    respond('get', '/api/utils/default-colors', [])
    server.use(
        http.get(apiUrl('/api/assignments'), ({ request }) => {
            const params = new URL(request.url).searchParams
            const statusIds = params.getAll('statusIds')
            const priorityIds = params.getAll('priorityIds')
            const items = tasks.filter(
                (task) =>
                    (statusIds.length === 0 || statusIds.includes(task.status.id)) &&
                    (priorityIds.length === 0 || (task.priority && priorityIds.includes(task.priority.id))),
            )
            return HttpResponse.json(paged(items))
        }),
    )
}

/** Kolumna tablicy po nazwie statusu. */
const column = (statusName: string) => screen.getByRole('heading', { level: 3, name: statusName }).closest('section') as HTMLElement

describe('Kanban', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('zadania trafiają do kolumn według statusu', async () => {
        mockKanban([
            makeAssignment({ id: 't1', name: 'Logowanie', status: STATUS_TODO, sprintId: 'sprint-1' }),
            makeAssignment({ id: 't2', name: 'Koszyk', status: STATUS_IN_PROGRESS, sprintId: 'sprint-1' }),
            makeAssignment({ id: 't3', name: 'Płatności', status: STATUS_DONE, sprintId: 'sprint-1' }),
        ])
        renderApp('/projects/project-1/tablica-kanban')

        expect(await within(await waitFor(() => column('Do zrobienia'))).findByText('Logowanie')).toBeInTheDocument()
        expect(await within(column('W trakcie')).findByText('Koszyk')).toBeInTheDocument()
        expect(await within(column('Zrobione')).findByText('Płatności')).toBeInTheDocument()
        expect(within(column('Do zrobienia')).queryByText('Koszyk')).not.toBeInTheDocument()
    })

    it('odznaczenie priorytetu zawęża karty na tablicy', async () => {
        mockKanban([
            makeAssignment({ id: 't1', name: 'Pilne', priority: PRIORITY_HIGH }),
            makeAssignment({ id: 't2', name: 'Może poczekać', priority: PRIORITY_LOW }),
        ])
        const { user } = renderApp('/projects/project-1/tablica-kanban')
        expect(await screen.findByText('Może poczekać')).toBeInTheDocument()
        expect(screen.getByText('Pilne')).toBeInTheDocument()

        await user.click(screen.getByRole('checkbox', { name: 'Niski' }))

        await waitFor(() => expect(screen.queryByText('Może poczekać')).not.toBeInTheDocument())
        expect(screen.getByText('Pilne')).toBeInTheDocument()
    })

    it('usunięcie zadania: potwierdzenie, a błąd serwera pokazuje toast i zostawia kartę', async () => {
        mockKanban([makeAssignment({ id: 't1', name: 'Do usunięcia' })])
        server.use(http.delete(apiUrl('/api/assignments/t1'), () => problem(403)))
        vi.spyOn(window, 'confirm').mockReturnValue(true)
        const { user } = renderApp('/projects/project-1/tablica-kanban')

        const card = (await screen.findByText('Do usunięcia')).closest('[data-assignment-id]') as HTMLElement
        await user.click(within(card).getByRole('button', { name: 'Opcje zadania' }))
        await user.click(screen.getByRole('menuitem', { name: 'Usuń zadanie' }))

        expect(window.confirm).toHaveBeenCalledWith('Czy na pewno chcesz usunąć to zadanie?')
        expect(await screen.findByText('Nie udało się usunąć zadania. Nie masz uprawnień do tej operacji.')).toBeInTheDocument()
        expect(screen.getByText('Do usunięcia')).toBeInTheDocument()
    })
})
