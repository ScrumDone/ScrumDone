import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, captureRequests, problem, respond } from '../../test/api'
import { paged } from '../../test/fixtures'
import { renderApp, TEST_USER } from '../../test/render'
import { server } from '../../test/server'
import type { UserSummary } from '../../types/user'

const ROLES = [
    { id: 'r-std', name: 'StandardUser' },
    { id: 'r-admin', name: 'Admin' },
    { id: 'r-pm', name: 'ProjectManager' },
]
const OTHER: UserSummary = { id: 'user-2', name: 'Bartek Nowak' }

function mockAdminPage(users: UserSummary[] = [TEST_USER, OTHER]) {
    respond('get', '/api/auth/roles', ROLES)
    respond('get', '/api/users', paged(users))
}

const dialog = () => screen.getByRole('dialog')

describe('Panel admina – zaproszenie', () => {
    it('walidacja loginu i e-maila: błędy pod polami, bez wysyłania', async () => {
        mockAdminPage()
        const requests = captureRequests('post', '/api/auth/invite')
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })

        await user.type(await screen.findByLabelText('Login'), 'zły login!')
        await user.type(screen.getByLabelText('E-mail'), 'nie-mail')
        await user.click(screen.getByRole('button', { name: 'Generuj link' }))

        expect(screen.getByText('Login może zawierać tylko litery, cyfry oraz znaki - . _ @ +')).toBeInTheDocument()
        expect(screen.getByText('Podaj poprawny adres e-mail.')).toBeInTheDocument()
        expect(requests).toHaveLength(0)
    })

    it('sukces: wysyła wybraną rolę, pokazuje link rejestracyjny i czyści formularz', async () => {
        mockAdminPage()
        const requests = captureRequests('post', '/api/auth/invite', () => HttpResponse.text('3f2c6a1e-8b7d-4c2a-9e1f-0a1b2c3d4e5f'))
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })

        await user.type(await screen.findByLabelText('Login'), 'bartek')
        await user.type(screen.getByLabelText('E-mail'), 'bartek@firma.pl')
        await user.click(screen.getByRole('radio', { name: 'Project Manager' }))
        await user.click(screen.getByRole('button', { name: 'Generuj link' }))

        expect(await screen.findByText(/\/rejestracja\/3f2c6a1e-8b7d-4c2a-9e1f-0a1b2c3d4e5f$/)).toBeInTheDocument()
        expect(requests).toEqual([{ userName: 'bartek', email: 'bartek@firma.pl', roles: ['r-pm'] }])
        expect(screen.getByLabelText('Login')).toHaveValue('')
    })

    it('zajęty login/e-mail (409): komunikat z serwera pod polem e-mail', async () => {
        mockAdminPage()
        server.use(http.post(apiUrl('/api/auth/invite'), () => problem(409, 'User with this username or email already exists.')))
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })

        await user.type(await screen.findByLabelText('Login'), 'anna')
        await user.type(screen.getByLabelText('E-mail'), 'anna@firma.pl')
        await user.click(screen.getByRole('button', { name: 'Generuj link' }))

        expect(await screen.findByText('User with this username or email already exists.')).toHaveAttribute('id', 'admin-email-error')
    })
})

describe('Panel admina – użytkownicy', () => {
    it('lista użytkowników i paginacja (następna strona pobiera page=2)', async () => {
        respond('get', '/api/auth/roles', ROLES)
        const pages: string[] = []
        server.use(
            http.get(apiUrl('/api/users'), ({ request }) => {
                const page = new URL(request.url).searchParams.get('page') ?? '1'
                pages.push(page)
                return HttpResponse.json(
                    page === '1'
                        ? paged([TEST_USER], { hasNextPage: true, totalPages: 2 })
                        : paged([OTHER], { page: 2, hasPreviousPage: true, totalPages: 2 }),
                )
            }),
        )
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })

        expect(await screen.findByRole('cell', { name: TEST_USER.name })).toBeInTheDocument()
        expect(screen.getByText('Strona 1 z 2')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Następna' }))

        expect(await screen.findByRole('cell', { name: OTHER.name })).toBeInTheDocument()
        expect(screen.getByText('Strona 2 z 2')).toBeInTheDocument()
        expect(pages).toEqual(['1', '2'])
    })

    it('edycja: zły e-mail blokuje zapis, błąd serwera jest pokazany w okienku', async () => {
        mockAdminPage()
        server.use(http.patch(apiUrl(`/api/users/${OTHER.id}`), () => problem(500)))
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })
        const row = (await screen.findByRole('cell', { name: OTHER.name })).closest('tr')!

        await user.click(within(row).getByRole('button', { name: 'Edytuj' }))
        await user.type(within(dialog()).getByLabelText('E-mail'), 'zly')
        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz' }))
        expect(within(dialog()).getByText('Podaj poprawny adres e-mail.')).toBeInTheDocument()

        await user.clear(within(dialog()).getByLabelText('E-mail'))
        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz' }))
        expect(await within(dialog()).findByText('Nie udało się zapisać zmian. Błąd serwera. Spróbuj ponownie za chwilę.')).toHaveAttribute('role', 'alert')
    })

    it('blokada wymaga potwierdzenia: najpierw okienko, dopiero „Zablokuj” w nim wysyła żądanie', async () => {
        mockAdminPage()
        const requests = captureRequests('put', `/api/users/${OTHER.id}/block`)
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })
        const row = (await screen.findByRole('cell', { name: OTHER.name })).closest('tr')!

        await user.click(within(row).getByRole('button', { name: 'Zablokuj' }))
        expect(within(dialog()).getByText(/Bartek Nowak nie będzie mógł się zalogować/)).toBeInTheDocument()
        expect(requests).toHaveLength(0)

        await user.click(within(dialog()).getByRole('button', { name: 'Zablokuj' }))
        await waitFor(() => expect(requests).toHaveLength(1))
    })
})

describe('Panel admina – role', () => {
    it('zaznaczone są obecne role; na własnym koncie rola Admin jest zablokowana', async () => {
        mockAdminPage()
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })
        respond('get', `/api/users/${TEST_USER.id}/roles`, [{ id: 'r-admin', name: 'Admin' }])
        const row = (await screen.findByRole('cell', { name: TEST_USER.name })).closest('tr')!

        await user.click(within(row).getByRole('button', { name: 'Role' }))

        const admin = await within(dialog()).findByRole('button', { name: 'Admin' })
        expect(admin).toHaveAttribute('aria-pressed', 'true')
        expect(admin).toBeDisabled()
        expect(within(dialog()).getByRole('button', { name: 'Standard User' })).toHaveAttribute('aria-pressed', 'false')
        expect(within(dialog()).getByText(/nie możesz odebrać sobie roli Admin/)).toBeInTheDocument()
    })

    it('dodanie roli zapisuje od razu, bez potwierdzenia', async () => {
        mockAdminPage()
        respond('get', `/api/users/${OTHER.id}/roles`, [{ id: 'r-std', name: 'StandardUser' }])
        const requests = captureRequests('put', `/api/users/${OTHER.id}/roles`, () => HttpResponse.json([]))
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })
        const row = (await screen.findByRole('cell', { name: OTHER.name })).closest('tr')!

        await user.click(within(row).getByRole('button', { name: 'Role' }))
        await user.click(await within(dialog()).findByRole('button', { name: 'Project Manager' }))
        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz role' }))

        await waitFor(() => expect(requests).toEqual([{ rolesIds: expect.arrayContaining(['r-std', 'r-pm']) }]))
    })

    it('odebranie roli wymaga potwierdzenia, a Enter w kroku potwierdzenia niczego nie zatwierdza', async () => {
        mockAdminPage()
        respond('get', `/api/users/${OTHER.id}/roles`, [
            { id: 'r-std', name: 'StandardUser' },
            { id: 'r-pm', name: 'ProjectManager' },
        ])
        const requests = captureRequests('put', `/api/users/${OTHER.id}/roles`, () => HttpResponse.json([]))
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })
        const row = (await screen.findByRole('cell', { name: OTHER.name })).closest('tr')!

        await user.click(within(row).getByRole('button', { name: 'Role' }))
        await user.click(await within(dialog()).findByRole('button', { name: 'Project Manager' }))
        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz role' }))

        expect(within(dialog()).getByText(/Odebrać użytkownikowi/)).toHaveTextContent('Project Manager')
        // Fokus po kliknięciu myszą: na bezpiecznym „Wróć”, więc Enter wraca do wyboru ról zamiast je odbierać.
        expect(within(dialog()).getByRole('button', { name: 'Wróć' })).toHaveFocus()
        await user.keyboard('{Enter}')
        expect(requests).toHaveLength(0)
        expect(within(dialog()).getByRole('button', { name: 'Zapisz role' })).toBeInTheDocument()

        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz role' }))
        await user.click(within(dialog()).getByRole('button', { name: 'Odbierz rolę' }))
        await waitFor(() => expect(requests).toEqual([{ rolesIds: ['r-std'] }]))
    })
})

describe('Panel admina – stany listy użytkowników', () => {
    it('ładowanie, a potem komunikat o braku użytkowników', async () => {
        mockAdminPage([])
        renderApp('/panel-administratora', { role: 'Admin' })

        expect(await screen.findByText('Ładowanie użytkowników...')).toBeInTheDocument()
        expect(await screen.findByText('Brak użytkowników.')).toBeInTheDocument()
    })

    it('błąd pobierania: komunikat zamiast tabeli', async () => {
        mockAdminPage()
        server.use(http.get(apiUrl('/api/users'), () => problem(500)))
        renderApp('/panel-administratora', { role: 'Admin' })

        expect(await screen.findByText('Nie udało się pobrać listy użytkowników.')).toHaveAttribute('role', 'alert')
        expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })
})

describe('Panel admina – akcje w tabeli', () => {
    /** Otwiera panel i klika akcję w wierszu Bartka. */
    async function openAction(action: 'Edytuj' | 'Role' | 'Zablokuj') {
        const { user } = renderApp('/panel-administratora', { role: 'Admin' })
        const row = (await screen.findByRole('cell', { name: OTHER.name })).closest('tr')!
        await user.click(within(row).getByRole('button', { name: action }))
        return user
    }

    it('udana edycja: wysyła tylko wypełnione pola, zamyka okienko i pokazuje komunikat', async () => {
        mockAdminPage()
        const requests = captureRequests('patch', `/api/users/${OTHER.id}`, () => HttpResponse.json(OTHER))
        const user = await openAction('Edytuj')

        await user.clear(within(dialog()).getByLabelText('Imię'))
        await user.type(within(dialog()).getByLabelText('Imię'), 'Bartosz Nowak')
        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz' }))

        expect(await screen.findByText('Zapisano dane użytkownika.')).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(requests).toEqual([{ name: 'Bartosz Nowak' }])
    })

    it('edycja z pustym imieniem: błąd pod polem, bez wysyłania', async () => {
        mockAdminPage()
        const requests = captureRequests('patch', `/api/users/${OTHER.id}`)
        const user = await openAction('Edytuj')

        await user.clear(within(dialog()).getByLabelText('Imię'))
        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz' }))

        expect(within(dialog()).getByText('Imię jest wymagane.')).toBeInTheDocument()
        expect(requests).toHaveLength(0)
    })

    it('zajęty login (409): komunikat z serwera pod polem „Login”', async () => {
        mockAdminPage()
        server.use(http.patch(apiUrl(`/api/users/${OTHER.id}`), () => problem(409, 'Username is already taken.')))
        const user = await openAction('Edytuj')

        await user.type(within(dialog()).getByLabelText('Login'), 'anna')
        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz' }))

        const error = await within(dialog()).findByText('Username is already taken.')
        expect(error.parentElement).toContainElement(within(dialog()).getByLabelText('Login'))
    })

    it('udana blokada: okienko znika i widać, kogo zablokowano', async () => {
        mockAdminPage()
        respond('put', `/api/users/${OTHER.id}/block`)
        const user = await openAction('Zablokuj')

        await user.click(within(dialog()).getByRole('button', { name: 'Zablokuj' }))

        expect(await screen.findByText('Zablokowano użytkownika Bartek Nowak.')).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('nieudana blokada: błąd w okienku, które zostaje otwarte', async () => {
        mockAdminPage()
        server.use(http.put(apiUrl(`/api/users/${OTHER.id}/block`), () => problem(500)))
        const user = await openAction('Zablokuj')

        await user.click(within(dialog()).getByRole('button', { name: 'Zablokuj' }))

        expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Nie udało się zapisać zmian.')
    })

    it('„Anuluj” przy blokadzie zamyka okienko i nic nie wysyła', async () => {
        mockAdminPage()
        const requests = captureRequests('put', `/api/users/${OTHER.id}/block`)
        const user = await openAction('Zablokuj')

        await user.click(within(dialog()).getByRole('button', { name: 'Anuluj' }))

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(requests).toHaveLength(0)
    })

    it('zapis bez żadnej roli: błąd, bez wysyłania', async () => {
        mockAdminPage()
        respond('get', `/api/users/${OTHER.id}/roles`, [{ id: 'r-std', name: 'StandardUser' }])
        const requests = captureRequests('put', `/api/users/${OTHER.id}/roles`)
        const user = await openAction('Role')

        await user.click(await within(dialog()).findByRole('button', { name: 'Standard User' }))
        await user.click(within(dialog()).getByRole('button', { name: 'Zapisz role' }))

        expect(within(dialog()).getByRole('alert')).toHaveTextContent('Wybierz co najmniej jedną rolę.')
        expect(requests).toHaveLength(0)
    })

    it('nieudane pobranie ról: zapis zablokowany, a „Spróbuj ponownie” pobiera role jeszcze raz', async () => {
        mockAdminPage()
        let fail = true
        server.use(
            http.get(apiUrl(`/api/users/${OTHER.id}/roles`), () =>
                fail ? problem(500) : HttpResponse.json([{ id: 'r-std', name: 'StandardUser' }]),
            ),
        )
        const user = await openAction('Role')

        expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Nie udało się pobrać obecnych ról użytkownika.')
        expect(within(dialog()).getByRole('button', { name: 'Zapisz role' })).toBeDisabled()

        fail = false
        await user.click(within(dialog()).getByRole('button', { name: 'Spróbuj ponownie' }))
        expect(await within(dialog()).findByRole('button', { name: 'Standard User' })).toHaveAttribute('aria-pressed', 'true')
    })
})
