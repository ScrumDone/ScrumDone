import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { respond } from '../../test/api'
import { makeSprintSummary, paged } from '../../test/fixtures'
import { renderHookWithProviders } from '../../test/render'
import type { SprintSummary } from '../../types/sprint'
import { useReportSprint, type SprintScope } from './useReportSprint'

// „Dziś” w testach to 20 maja 2026.
const PAST = makeSprintSummary({ id: 'past', startDate: '2026-04-27T00:00:00Z', endDate: '2026-05-10T00:00:00Z' })
const ONGOING = makeSprintSummary({ id: 'ongoing', startDate: '2026-05-11T00:00:00Z', endDate: '2026-05-24T00:00:00Z' })
const FUTURE = makeSprintSummary({ id: 'future', startDate: '2026-05-25T00:00:00Z', endDate: '2026-06-07T00:00:00Z' })
const LATER = makeSprintSummary({ id: 'later', startDate: '2026-06-08T00:00:00Z', endDate: '2026-06-21T00:00:00Z' })

beforeEach(() => {
    // Zatrzymany jest tylko zegar; prawdziwe timery są potrzebne React Query i waitFor.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-05-20T10:00:00Z'))
})

/** Hook po wczytaniu podanych sprintów projektu p1. */
async function loadSprints(sprints: SprintSummary[], scope: SprintScope) {
    respond('get', '/api/projects/p1/sprints', paged(sprints))
    const hook = renderHookWithProviders(({ projectId }) => useReportSprint(projectId, scope), { projectId: 'p1' })
    await waitFor(() => expect(hook.result.current.isLoading).toBe(false))
    expect(hook.result.current.isError).toBe(false)
    return hook
}

const ids = (sprints: { id: string }[]) => sprints.map((sprint) => sprint.id)

describe('useReportSprint – które sprinty są na liście', () => {
    it('upcoming: trwający i przyszły, bez zakończonego', async () => {
        const { result } = await loadSprints([PAST, ONGOING, FUTURE], 'upcoming')
        expect(ids(result.current.sprints)).toEqual(['ongoing', 'future'])
    })

    it('started: trwający i zakończony (od najnowszego), bez przyszłego', async () => {
        const { result } = await loadSprints([PAST, ONGOING, FUTURE], 'started')
        expect(ids(result.current.sprints)).toEqual(['ongoing', 'past'])
    })

    it('upcoming: gdy są tylko zakończone, lista i wybór są puste', async () => {
        const { result } = await loadSprints([PAST], 'upcoming')
        expect(result.current.sprints).toEqual([])
        expect(result.current.sprintId).toBe('')
    })

    it('started: gdy są tylko przyszłe, lista i wybór są puste', async () => {
        const { result } = await loadSprints([FUTURE], 'started')
        expect(result.current.sprints).toEqual([])
        expect(result.current.sprintId).toBe('')
    })
})

describe('useReportSprint – wybrany sprint', () => {
    it.each([
        { scope: 'upcoming', title: 'najbliższy zaplanowany', sprints: [ONGOING, FUTURE, LATER], expected: 'future' },
        { scope: 'upcoming', title: 'trwający, gdy nic nie zaplanowano', sprints: [PAST, ONGOING], expected: 'ongoing' },
        { scope: 'started', title: 'trwający', sprints: [PAST, ONGOING, FUTURE], expected: 'ongoing' },
        {
            scope: 'started',
            title: 'ostatni zakończony, gdy żaden nie trwa',
            sprints: [makeSprintSummary({ id: 'oldest', startDate: '2026-04-01T00:00:00Z', endDate: '2026-04-14T00:00:00Z' }), PAST, FUTURE],
            expected: 'past',
        },
    ] as const)('$scope: domyślnie $title', async ({ scope, sprints, expected }) => {
        const { result } = await loadSprints([...sprints], scope)
        expect(result.current.sprintId).toBe(expected)
    })

    it('po zmianie projektu ręczny wybór wraca do domyślnego', async () => {
        respond('get', '/api/projects/p2/sprints', paged([{ ...FUTURE, id: 'p2-future' }, { ...LATER, id: 'p2-later' }]))
        const { result, rerender } = await loadSprints([ONGOING, FUTURE, LATER], 'upcoming')

        act(() => result.current.setSprintId('later'))
        expect(result.current.sprintId).toBe('later')

        rerender({ projectId: 'p2' })
        await waitFor(() => expect(result.current.sprintId).toBe('p2-future'))
    })

    it('bez projektu nie wysyła zapytania', () => {
        // Zapytanie bez podstawionej odpowiedzi oblałoby test (setup.ts).
        const { result } = renderHookWithProviders(() => useReportSprint(''), undefined)
        expect(result.current).toMatchObject({ sprints: [], sprintId: '', isLoading: false })
    })
})
