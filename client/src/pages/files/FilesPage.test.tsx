import { screen } from '@testing-library/react'
import { http } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiUrl, problem, respond } from '../../test/api'
import { paged } from '../../test/fixtures'
import { renderApp, TEST_USER } from '../../test/render'
import { server } from '../../test/server'
import type { FileDto } from '../../types/file'

const file = (overrides: Partial<FileDto>): FileDto => ({
    id: 'f1',
    name: 'umowa.docx',
    sizeBytes: 2048,
    createdAt: '2026-05-01T08:00:00Z',
    authorId: TEST_USER.id,
    isPublic: true,
    description: null,
    projectId: null,
    assignmentId: null,
    messageId: null,
    labels: [],
    ...overrides,
})

/** Repozytorium plików: pliki samodzielne i przypięte do projektów/zadań to dwa zapytania, plus autorzy i projekty. */
function mockFilesPage(files: FileDto[]) {
    server.use(
        http.get(apiUrl('/api/files'), ({ request }) => {
            const standalone = new URL(request.url).searchParams.get('standalone') === 'true'
            const items = files.filter((f) => (f.projectId === null && f.assignmentId === null) === standalone)
            return Response.json(paged(items))
        }),
    )
    respond('get', '/api/users', paged([TEST_USER]))
    respond('get', '/api/projects', paged([]))
    respond('get', '/api/file-labels', [])
    respond('get', `/api/users/${TEST_USER.id}/roles`, [])
}

describe('Pliki', () => {
    it('lista łączy pliki samodzielne i przypięte do zadań', async () => {
        mockFilesPage([file({}), file({ id: 'f2', name: 'specyfikacja.pdf', assignmentId: 't1' })])
        renderApp('/files')

        expect(await screen.findByText('umowa.docx')).toBeInTheDocument()
        expect(screen.getByText('specyfikacja.pdf')).toBeInTheDocument()
    })

    it('pusta lista: „Brak plików”', async () => {
        mockFilesPage([])
        renderApp('/files')

        expect(await screen.findByRole('heading', { name: 'Brak plików' })).toBeInTheDocument()
    })

    it('błąd pobierania listy: komunikat zamiast listy', async () => {
        mockFilesPage([])
        server.use(http.get(apiUrl('/api/files'), () => problem(500, 'Storage unavailable')))
        renderApp('/files')

        expect(await screen.findByText('Storage unavailable')).toBeInTheDocument()
    })

    it('pobranie pliku, którego już nie ma (404): komunikat „Brak dostępu do pliku albo plik nie istnieje.”', async () => {
        mockFilesPage([file({})])
        server.use(http.get(apiUrl('/api/files/f1'), () => problem(404)))
        const { user } = renderApp('/files')

        await user.click(await screen.findByRole('button', { name: /Pobierz/ }))

        expect(await screen.findByText('Brak dostępu do pliku albo plik nie istnieje.')).toBeInTheDocument()
    })

    it('pobranie pliku bez uprawnień (403): ten sam komunikat co przy braku pliku', async () => {
        mockFilesPage([file({})])
        server.use(http.get(apiUrl('/api/files/f1'), () => problem(403)))
        const { user } = renderApp('/files')

        await user.click(await screen.findByRole('button', { name: /Pobierz/ }))

        expect(await screen.findByText('Brak dostępu do pliku albo plik nie istnieje.')).toBeInTheDocument()
    })

    it('cudzy publiczny plik projektu nie pokazuje edycji ani usuwania', async () => {
        mockFilesPage([
            file({
                id: 'f-foreign',
                name: 'cudzy.pdf',
                authorId: 'user-2',
                isPublic: true,
                projectId: 'p1',
            }),
        ])
        renderApp('/files')

        expect(await screen.findByText('cudzy.pdf')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Edytuj/ })).not.toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /Usuń/ })).not.toBeInTheDocument()
    })

    it('pokazuje etykiety pliku i filtruje po nich', async () => {
        mockFilesPage([
            file({
                labels: [{ id: 'l1', name: 'Umowa', hexColor: '#112233' }],
            }),
            file({ id: 'f2', name: 'notatka.txt' }),
        ])
        const { user } = renderApp('/files')

        expect(await screen.findByText('umowa.docx')).toBeInTheDocument()
        expect(screen.getByText('Umowa')).toBeInTheDocument()

        await user.click(screen.getByRole('button', { name: 'Wszystkie etykiety' }))
        await user.click(screen.getByRole('button', { name: 'Umowa' }))

        expect(screen.getByText('umowa.docx')).toBeInTheDocument()
        expect(screen.queryByText('notatka.txt')).not.toBeInTheDocument()
    })

    it('zmiana nazwy etykiety otwiera modal zamiast promptu przeglądarki', async () => {
        mockFilesPage([file({})])
        respond('get', '/api/file-labels', [{ id: 'l1', name: 'Umowa', hexColor: '#112233' }])
        const prompt = vi.spyOn(window, 'prompt')
        const { user } = renderApp('/files')

        await user.click(await screen.findByRole('button', { name: 'Zmień nazwę etykiety Umowa' }))

        expect(prompt).not.toHaveBeenCalled()
        expect(screen.getByRole('heading', { name: 'Zmień nazwę etykiety' })).toBeInTheDocument()
        expect(screen.getByLabelText('Nowa nazwa etykiety')).toHaveValue('Umowa')

        await user.click(screen.getByRole('button', { name: 'Anuluj' }))
        expect(screen.queryByRole('heading', { name: 'Zmień nazwę etykiety' })).not.toBeInTheDocument()
        prompt.mockRestore()
    })
})
