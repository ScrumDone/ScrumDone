import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { apiUrl, captureRequests, problem, respond } from '../../test/api'
import { makeAssignment, paged, PRIORITIES, STATUSES } from '../../test/fixtures'
import { renderWithProviders } from '../../test/render'
import { server } from '../../test/server'
import TaskCreateModal from './TaskCreateModal'

function mockTaskFormData() {
    respond('get', '/api/assignments/statuses', STATUSES)
    respond('get', '/api/assignments/priorities', PRIORITIES)
    respond('get', '/api/projects/project-1/sprints', paged([]))
    respond('get', '/api/projects/project-1/assignment-labels', [])
}

function renderModal() {
    const onClose = vi.fn()
    const result = renderWithProviders(<TaskCreateModal isOpen onClose={onClose} teamMembers={[]} projectId="project-1" />)
    return { ...result, onClose }
}

const nameInput = () => screen.getByPlaceholderText('Wpisz tytuł zadania')
const submit = () => screen.getByRole('button', { name: 'Utwórz zadanie' })
const dueDateInput = () => document.querySelector<HTMLInputElement>('input[type="date"]')!

describe('Zadanie – tworzenie', () => {
    it('pusta nazwa: komunikat i brak wysyłania', async () => {
        mockTaskFormData()
        const posts = captureRequests('post', '/api/assignments')
        const { user, onClose } = renderModal()

        await user.type(nameInput(), '   ')
        await user.click(submit())

        expect(await screen.findByText('Nazwa zadania jest wymagana.')).toBeInTheDocument()
        expect(posts).toHaveLength(0)
        expect(onClose).not.toHaveBeenCalled()
    })

    it('zła estymata: tekst odrzucony już przy wpisywaniu, wartość ponad limit daje błąd', async () => {
        mockTaskFormData()
        const posts = captureRequests('post', '/api/assignments')
        const { user } = renderModal()
        const estimate = screen.getByPlaceholderText('np. 4h')

        await user.type(estimate, 'abc')
        expect(estimate).toHaveValue('')

        await user.type(nameInput(), 'Zadanie')
        await user.type(estimate, '150')
        await user.click(submit())

        expect(screen.getByText('Maksymalnie 100h.')).toBeInTheDocument()
        expect(posts).toHaveLength(0)
    })

    it('termin w przeszłości jest dozwolony i trafia do API; popup się zamyka', async () => {
        mockTaskFormData()
        const posts = captureRequests('post', '/api/assignments', () => HttpResponse.json(makeAssignment({ id: 'new' }), { status: 201 }))
        const { user, onClose } = renderModal()

        await user.type(nameInput(), 'Raport za kwiecień')
        await user.type(dueDateInput(), '2020-04-30')
        await user.type(screen.getByPlaceholderText('np. 4h'), '2,5h')
        await user.click(submit())

        await waitFor(() => expect(onClose).toHaveBeenCalled())
        expect(posts).toEqual([
            expect.objectContaining({ name: 'Raport za kwiecień', dueDate: '2020-04-30', timeEstimate: 2.5, projectId: 'project-1' }),
        ])
    })

    it('część plików się nie wgrała: zadanie jest utworzone, a toast mówi, których plików brakuje', async () => {
        mockTaskFormData()
        respond('post', '/api/assignments', makeAssignment({ id: 'new' }), 201)
        server.use(
            http.post(apiUrl('/api/files'), async ({ request }) => {
                const form = await request.formData()
                const file = form.get('File') as File
                return file.name === 'zly.pdf' ? problem(500) : HttpResponse.json({ id: 'f1', name: file.name }, { status: 201 })
            }),
        )
        const { user, onClose } = renderModal()

        await user.type(nameInput(), 'Z plikami')
        const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')!
        await user.upload(fileInput, [
            new File(['ok'], 'dobry.pdf', { type: 'application/pdf' }),
            new File(['x'], 'zly.pdf', { type: 'application/pdf' }),
        ])
        await user.click(submit())

        expect(await screen.findByText(/Zadanie zostało utworzone, ale nie udało się dodać plików: zly\.pdf\./)).toBeInTheDocument()
        expect(onClose).toHaveBeenCalled()
    })

    it('błąd serwera przy tworzeniu: toast, popup zostaje otwarty', async () => {
        mockTaskFormData()
        server.use(http.post(apiUrl('/api/assignments'), () => problem(500)))
        const { user, onClose } = renderModal()

        await user.type(nameInput(), 'Zadanie')
        await user.click(submit())

        expect(await screen.findByText('Nie udało się utworzyć zadania. Błąd serwera. Spróbuj ponownie za chwilę.')).toBeInTheDocument()
        expect(onClose).not.toHaveBeenCalled()
        expect(nameInput()).toHaveValue('Zadanie')
    })
})
