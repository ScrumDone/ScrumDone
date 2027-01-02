import { createRef } from 'react'
import { act, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, problem, respond } from '../../test/api'
import { paged } from '../../test/fixtures'
import { renderWithProviders, TEST_USER } from '../../test/render'
import { server } from '../../test/server'
import { setAuthSession } from '../../lib/authSession'
import { TaskDescriptionFiles, type TaskDescriptionFilesHandle } from './TaskDescriptionFiles'

const oldFile = {
    id: 'old',
    name: 'stary.txt',
    sizeBytes: 10,
    createdAt: '2026-05-01T08:00:00Z',
    authorId: TEST_USER.id,
    isPublic: true,
    description: null,
    projectId: 'p1',
    assignmentId: 't1',
    messageId: null,
    labels: [],
    canManage: true,
}

/** API z jednym plikiem zadania; DELETE drugi raz zwraca 404, jak backend. */
function mockTaskFiles({ uploadStatuses, deleteStatuses = [] }: { uploadStatuses: number[]; deleteStatuses?: number[] }) {
    const calls: string[] = []
    let deleted = false
    setAuthSession({ userName: 'anna.testowa' })
    respond('get', '/api/users/current', TEST_USER)
    respond('get', `/api/users/${TEST_USER.id}/roles`, [])
    server.use(
        http.get(apiUrl('/api/files'), () => Response.json(paged(deleted ? [] : [oldFile]))),
        http.post(apiUrl('/api/files'), () => {
            const status = uploadStatuses.shift() ?? 201
            calls.push(`upload ${status}`)
            return status === 201 ? HttpResponse.json({ id: 'new' }, { status }) : problem(status)
        }),
        http.delete(apiUrl('/api/files/old'), () => {
            const status = deleteStatuses.shift() ?? (deleted ? 404 : 204)
            calls.push(`delete ${status}`)
            if (status !== 204) return problem(status)
            deleted = true
            return new HttpResponse(null, { status })
        }),
    )
    return calls
}

async function stageAddAndDelete() {
    const ref = createRef<TaskDescriptionFilesHandle>()
    const { user } = renderWithProviders(<TaskDescriptionFiles ref={ref} assignmentId="t1" isEditing />)
    await user.click(await screen.findByTitle('Usuń plik'))
    await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, new File(['x'], 'nowy.txt'))
    return ref
}

describe('Pliki zadania – zapis', () => {
    it('nieudany upload niczego nie usuwa, a ponowny zapis się udaje', async () => {
        const calls = mockTaskFiles({ uploadStatuses: [500] })
        const ref = await stageAddAndDelete()

        await act(() => expect(ref.current!.commit()).rejects.toThrow())
        expect(calls).toEqual(['upload 500'])

        await act(() => ref.current!.commit())
        expect(calls).toEqual(['upload 500', 'upload 201', 'delete 204'])
        await waitFor(() => expect(ref.current!.hasPendingChanges()).toBe(false))
    })

    it('nieudane usunięcie: ponowny zapis nie wgrywa pliku drugi raz i godzi się z 404', async () => {
        const calls = mockTaskFiles({ uploadStatuses: [], deleteStatuses: [500, 404] })
        const ref = await stageAddAndDelete()

        await act(() => expect(ref.current!.commit()).rejects.toThrow())
        await act(() => ref.current!.commit())

        expect(calls).toEqual(['upload 201', 'delete 500', 'delete 404'])
        await waitFor(() => expect(ref.current!.hasPendingChanges()).toBe(false))
    })
})
