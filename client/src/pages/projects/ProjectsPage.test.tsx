import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, problem, respond } from '../../test/api'
import { makeProjectListItem, paged } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import type { ProjectListItem } from '../../types/project'

const USERS = [
    { id: 'user-1', name: 'Anna Testowa' },
    { id: 'user-2', name: 'Bartek Nowak' },
]

/** Użytkownicy, firmy i paleta kolorów – to, czego potrzebuje popup „Nowy projekt”. */
function mockCreateModalData() {
    respond('get', '/api/users', paged(USERS))
    respond('get', '/api/companies', paged([]))
    respond('get', '/api/utils/default-colors', ['#0072B2', '#D55E00'])
}

/** Wszystko, co strona Projekty pobiera na start. */
function mockProjectsPage(projects: ProjectListItem[]) {
    respond('get', '/api/projects', paged(projects))
    mockCreateModalData()
}

const openCreateModal = async (user: ReturnType<typeof renderApp>['user']) => {
    await user.click(await screen.findByRole('button', { name: 'Dodaj projekt' }))
    return screen.getByRole('heading', { name: 'Nowy projekt' }).closest('[data-enter-scope]') as HTMLElement
}

describe('Projekty – lista', () => {
    it('pokazuje każdy projekt z API jako kartę z linkiem do tablicy', async () => {
        mockProjectsPage([
            makeProjectListItem({ id: 'p1', name: 'Sklep internetowy', companyName: 'ACME' }),
            makeProjectListItem({ id: 'p2', name: 'Aplikacja mobilna' }),
        ])
        renderApp('/projects')

        const shop = await screen.findByRole('heading', { name: 'Sklep internetowy' })
        expect(shop.closest('a')).toHaveAttribute('href', '/projects/p1/tablica-kanban')
        expect(screen.getByText('ACME')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'Aplikacja mobilna' })).toBeInTheDocument()
    })

    it('pusta lista: „Brak projektów”; ładowanie: komunikat ładowania', async () => {
        mockProjectsPage([])
        renderApp('/projects')

        expect(await screen.findByText('Ładowanie projektów...')).toBeInTheDocument()
        expect(await screen.findByRole('heading', { name: 'Brak projektów' })).toBeInTheDocument()
    })

    it('błąd API: komunikat zamiast listy', async () => {
        mockProjectsPage([])
        server.use(http.get(apiUrl('/api/projects'), () => problem(500, 'Server error')))
        renderApp('/projects')

        expect(await screen.findByText(/Nie udało się załadować projektów/)).toBeInTheDocument()
    })
})

describe('Projekty – tworzenie', () => {
    it('utworzony projekt pojawia się na liście bez odświeżania strony', async () => {
        let projects: ProjectListItem[] = []
        const sent: unknown[] = []
        mockCreateModalData()
        server.use(
            http.get(apiUrl('/api/projects'), () => HttpResponse.json(paged(projects))),
            http.post(apiUrl('/api/projects'), async ({ request }) => {
                sent.push(await request.json())
                projects = [makeProjectListItem({ id: 'new', name: 'Nowy CRM' })]
                return HttpResponse.json({ id: 'new' }, { status: 201 })
            }),
        )
        const { user } = renderApp('/projects')
        expect(await screen.findByRole('heading', { name: 'Brak projektów' })).toBeInTheDocument()

        const modal = await openCreateModal(user)
        await user.type(within(modal).getByPlaceholderText('Wpisz nazwę projektu'), '  Nowy CRM ')
        await user.click(within(modal).getByRole('button', { name: 'Scrum' }))
        await user.click(within(modal).getByRole('checkbox', { name: /Bartek Nowak/ }))
        await user.click(within(modal).getByRole('button', { name: 'Utwórz projekt' }))

        expect(await screen.findByRole('heading', { name: 'Nowy CRM' })).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: 'Nowy projekt' })).not.toBeInTheDocument()
        expect(sent).toEqual([{ name: 'Nowy CRM', teamMemberIds: ['user-2'], isSetToScrum: true }])
    })

    it('pusta nazwa (albo same spacje) blokuje przycisk i Enter', async () => {
        mockProjectsPage([])
        const { user } = renderApp('/projects')
        const modal = await openCreateModal(user)
        const save = within(modal).getByRole('button', { name: 'Utwórz projekt' })

        expect(save).toBeDisabled()
        await user.type(within(modal).getByPlaceholderText('Wpisz nazwę projektu'), '   {Enter}')
        expect(save).toBeDisabled()
        // Gdyby Enter coś wysłał, test oblałby się na niepodstawionym POST /api/projects.
    })

    it('data końca przed datą startu: błąd od razu pod datami, zapis zablokowany; poprawa daty odblokowuje', async () => {
        mockProjectsPage([])
        const { user } = renderApp('/projects')
        const modal = await openCreateModal(user)
        await user.type(within(modal).getByPlaceholderText('Wpisz nazwę projektu'), 'Daty')
        const start = within(modal).getByLabelText('Data rozpoczęcia')
        const end = within(modal).getByLabelText('Data zakończenia')

        await user.type(start, '2026-05-10')
        await user.type(end, '2026-05-02')

        expect(within(modal).getByRole('alert')).toHaveTextContent('Data zakończenia nie może być wcześniejsza niż data rozpoczęcia.')
        expect(end).toHaveAttribute('aria-invalid', 'true')
        expect(within(modal).getByRole('button', { name: 'Utwórz projekt' })).toBeDisabled()

        await user.clear(end)
        await user.type(end, '2026-05-10')
        expect(within(modal).queryByRole('alert')).not.toBeInTheDocument()
        expect(within(modal).getByRole('button', { name: 'Utwórz projekt' })).toBeEnabled()
    })

    it('błąd serwera: komunikat w popupie, popup zostaje otwarty z wpisanymi danymi', async () => {
        mockProjectsPage([])
        server.use(http.post(apiUrl('/api/projects'), () => problem(409, 'Project with this name already exists.')))
        const { user } = renderApp('/projects')
        const modal = await openCreateModal(user)
        await user.type(within(modal).getByPlaceholderText('Wpisz nazwę projektu'), 'Sklep{Enter}')

        expect(await within(modal).findByText('Project with this name already exists.')).toBeInTheDocument()
        expect(within(modal).getByPlaceholderText('Wpisz nazwę projektu')).toHaveValue('Sklep')
        // Treść błędu jest obok przycisków, a nie w przycisku – przycisk ma ten sam napis (regresja z #503).
        expect(within(modal).getByRole('button', { name: 'Utwórz projekt' })).toBeEnabled()
    })

    it('Anuluj zamyka popup, a ponowne otwarcie zaczyna od pustego formularza', async () => {
        mockProjectsPage([])
        const { user } = renderApp('/projects')
        let modal = await openCreateModal(user)
        await user.type(within(modal).getByPlaceholderText('Wpisz nazwę projektu'), 'Szkic')
        await user.click(within(modal).getByRole('button', { name: 'Anuluj' }))

        modal = await openCreateModal(user)
        await waitFor(() => expect(within(modal).getByPlaceholderText('Wpisz nazwę projektu')).toHaveValue(''))
    })
})
