import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiUrl, captureRequests, problem, respond } from '../../test/api'
import { paged } from '../../test/fixtures'
import { renderApp } from '../../test/render'
import { server } from '../../test/server'
import type { CompanyDetail, CompanyListItem, CompanyNote } from '../../types/company'
import type { ContactPerson } from '../../types/contact'

const contact = (overrides: Partial<ContactPerson>): ContactPerson => ({
    id: 'k1',
    name: 'Jan Kowalski',
    role: 'Prezes',
    email: 'jan@acme.pl',
    phone: '500 600 700',
    isPrimary: true,
    ...overrides,
})

const listItem = (overrides: Partial<CompanyListItem>): CompanyListItem => ({
    id: 'c1',
    name: 'ACME',
    nip: '1234567890',
    createdAt: '2026-05-01T08:00:00Z',
    updatedAt: '2026-05-01T08:00:00Z',
    mainContact: contact({}),
    contactPeopleCount: 1,
    projectsCount: 2,
    ...overrides,
})

const CONTACTS = [contact({}), contact({ id: 'k2', name: 'Ewa Nowak', role: 'Księgowa', email: 'ewa@acme.pl', phone: null, isPrimary: false })]

const detail = (overrides: Partial<CompanyDetail> = {}): CompanyDetail => ({
    id: 'c1',
    name: 'ACME Sp. z o.o.',
    nip: '1234567890',
    krs: '0000123456',
    regon: '987654321',
    address: 'ul. Długa 1, Gdańsk',
    createdAt: '2026-05-01T08:00:00Z',
    updatedAt: '2026-05-01T08:00:00Z',
    contactPeopleCount: CONTACTS.length,
    projectCount: 0,
    contacts: CONTACTS,
    ...overrides,
})

/** Wszystko, co strona szczegółów firmy pobiera na start. */
function mockCompanyDetails(company: CompanyDetail = detail(), notes: CompanyNote[] = []) {
    respond('get', `/api/companies/${company.id}`, company)
    respond('get', `/api/companies/${company.id}/contacts`, paged(company.contacts))
    respond('get', `/api/companies/${company.id}/notes`, paged(notes))
    respond('get', `/api/companies/${company.id}/logs`, paged([]))
    respond('get', '/api/users', paged([]))
    respond('get', '/api/projects', paged([]))
}

describe('Firmy – lista', () => {
    it('pokazuje każdą firmę z API: nazwę, NIP i główny kontakt', async () => {
        respond('get', '/api/companies', paged([
            listItem({}),
            listItem({ id: 'c2', name: 'Beta', nip: null, mainContact: null, contactPeopleCount: 0, projectsCount: 0 }),
        ]))
        renderApp('/companies')

        expect(await screen.findByRole('heading', { name: 'ACME' })).toBeInTheDocument()
        expect(screen.getByText('NIP: 1234567890')).toBeInTheDocument()
        expect(screen.getByText('Jan Kowalski')).toBeInTheDocument()
        expect(screen.getByText('jan@acme.pl')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: 'Beta' })).toBeInTheDocument()
    })

    it('pusta lista i błąd API', async () => {
        respond('get', '/api/companies', paged([]))
        const { unmount } = renderApp('/companies')
        expect(await screen.findByText('Brak firm. Dodaj pierwszą firmę przyciskiem powyżej.')).toBeInTheDocument()
        unmount()

        server.use(http.get(apiUrl('/api/companies'), () => problem(500, 'Server error')))
        renderApp('/companies')
        expect(await screen.findByText(/Błąd:/)).toBeInTheDocument()
    })
})

describe('Firmy – szczegóły', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('każde pole firmy i każda osoba kontaktowa jest na ekranie', async () => {
        mockCompanyDetails()
        renderApp('/companies/c1')

        expect(await screen.findByRole('heading', { level: 1, name: 'ACME Sp. z o.o.' })).toBeInTheDocument()
        for (const value of ['1234567890', '987654321', '0000123456', 'ul. Długa 1, Gdańsk']) {
            expect(screen.getByText(value)).toBeInTheDocument()
        }
        const contacts = screen.getByRole('heading', { name: 'Osoby kontaktowe' }).parentElement!
        for (const value of ['Jan Kowalski', 'Prezes', 'Ewa Nowak', 'Księgowa', '500 600 700']) {
            expect(within(contacts).getByText(value)).toBeInTheDocument()
        }
        expect(within(contacts).getAllByText('jan@acme.pl').length).toBeGreaterThan(0)
    })

    it('brakujące pola (NIP, REGON, adres, telefon) pokazują „—” i nie psują widoku', async () => {
        mockCompanyDetails(detail({ nip: null, regon: null, krs: null, address: null, contacts: [contact({ phone: null })] }))
        renderApp('/companies/c1')

        expect(await screen.findByRole('heading', { level: 1, name: 'ACME Sp. z o.o.' })).toBeInTheDocument()
        expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(5)
    })

    it('nieistniejąca firma (404): komunikat błędu zamiast strony', async () => {
        mockCompanyDetails()
        server.use(http.get(apiUrl('/api/companies/c1'), () => problem(404, 'Company not found.')))
        renderApp('/companies/c1')

        expect(await screen.findByText(/Błąd: Company not found\./)).toBeInTheDocument()
    })

    it('usunięcie kontaktu: najpierw potwierdzenie; „Anuluj” nic nie usuwa, „OK” wysyła DELETE', async () => {
        mockCompanyDetails()
        const deletes = captureRequests('delete', '/api/companies/c1/contacts/k2')
        const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
        const { user } = renderApp('/companies/c1')
        await screen.findByRole('heading', { name: 'Osoby kontaktowe' })
        const menus = screen.getAllByRole('button', { name: 'Opcje kontaktu' })

        await user.click(menus[1]!)
        await user.click(screen.getByRole('menuitem', { name: 'Usuń' }))
        expect(confirm).toHaveBeenCalledWith('Czy na pewno chcesz usunąć tę osobę kontaktową?')
        expect(deletes).toHaveLength(0)

        await user.click(menus[1]!)
        await user.click(screen.getByRole('menuitem', { name: 'Usuń' }))
        await waitFor(() => expect(deletes).toHaveLength(1))
    })

    it('dodanie notatki wysyła treść i czyści pole', async () => {
        mockCompanyDetails()
        const created: CompanyNote = {
            id: 'n1', content: 'Spotkanie w piątek', isEdited: false,
            author: { id: 'user-1', name: 'Anna Testowa' }, createdAt: '2026-05-20T10:00:00Z', updatedAt: '2026-05-20T10:00:00Z',
        }
        const posts = captureRequests('post', '/api/companies/c1/notes', () => HttpResponse.json(created, { status: 201 }))
        const { user } = renderApp('/companies/c1')

        await user.click(await screen.findByRole('button', { name: /Notatki/ }))
        const textarea = screen.getByPlaceholderText('Wpisz treść notatki...')
        expect(screen.getByRole('button', { name: 'Dodaj notatkę' })).toBeDisabled()
        await user.type(textarea, 'Spotkanie w piątek')
        await user.click(screen.getByRole('button', { name: 'Dodaj notatkę' }))

        await waitFor(() => expect(posts).toEqual([{ content: 'Spotkanie w piątek' }]))
        await waitFor(() => expect(textarea).toHaveValue(''))
    })

    it('usunięcie firmy: potwierdzenie, przekierowanie na listę i brak fałszywego toastu „nie udało się odświeżyć”', async () => {
        mockCompanyDetails()
        let deleted = false
        server.use(
            http.delete(apiUrl('/api/companies/c1'), () => {
                deleted = true
                return new HttpResponse(null, { status: 204 })
            }),
            // Po usunięciu firma już nie istnieje – gdyby strona szczegółów odświeżyła się po usunięciu, dostałaby 404.
            http.get(apiUrl('/api/companies/c1'), () => (deleted ? problem(404) : HttpResponse.json(detail()))),
        )
        respond('get', '/api/companies', paged([]))
        vi.spyOn(window, 'confirm').mockReturnValue(true)
        const { user } = renderApp('/companies/c1')

        await user.click(await screen.findByRole('button', { name: 'Edytuj' }))
        await user.click(screen.getByRole('button', { name: 'Usuń firmę' }))

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/companies$/))
        expect(await screen.findByText('Brak firm. Dodaj pierwszą firmę przyciskiem powyżej.')).toBeInTheDocument()
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
})
