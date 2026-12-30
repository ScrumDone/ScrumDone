import { waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl } from '../../test/api'
import { makeCompletedAssignment, makeCompletedReport } from '../../test/fixtures'
import { renderHookWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { useCompletedReport, type CompletedReportFilters } from './useCompletedReport'

const NO_FILTERS: CompletedReportFilters = { from: '', to: '', companyId: '', projectId: '', userId: '' }
const ANNA = { id: 'u1', name: 'Anna Testowa' }
const BARTEK = { id: 'u2', name: 'Bartek Nowak' }

const REPORT = makeCompletedReport([
    {
        id: 'p1',
        name: 'Sklep',
        assignments: [
            makeCompletedAssignment({ name: 'Koszyk', timeEstimate: 5, assignees: [ANNA, BARTEK] }),
            makeCompletedAssignment({ name: 'Płatności', timeEstimate: 8, assignees: [BARTEK] }),
            makeCompletedAssignment({ name: 'Bez estymaty', timeEstimate: null, assignees: [ANNA] }),
        ],
    },
    { id: 'p2', name: 'CRM', assignments: [makeCompletedAssignment({ name: 'Import', timeEstimate: 3, assignees: [BARTEK] })] },
])

/** Podstawia raport i zapisuje parametry każdego zapytania. */
function mockReport() {
    const queries: Record<string, string>[] = []
    server.use(
        http.get(apiUrl('/api/reports/completed-report'), ({ request }) => {
            queries.push(Object.fromEntries(new URL(request.url).searchParams))
            return HttpResponse.json(REPORT)
        }),
    )
    return queries
}

describe('useCompletedReport', () => {
    it('wybrana osoba: tylko jej zadania, przeliczone sumy, bez pustych projektów', async () => {
        mockReport()
        const { result } = renderHookWithProviders(useCompletedReport, { ...NO_FILTERS, userId: ANNA.id })

        await waitFor(() => expect(result.current.isSuccess).toBe(true))

        expect(result.current.data?.projects).toHaveLength(1)
        expect(result.current.data?.projects[0]).toMatchObject({ name: 'Sklep', completedCount: 2, estimateHours: 5 })
        expect(result.current.data?.projects[0]?.assignments.map((a) => a.name)).toEqual(['Koszyk', 'Bez estymaty'])
        expect(result.current.data?.totals).toEqual({ completedCount: 2, estimateHours: 5, projectCount: 1 })
    })

    it('zmiana osoby filtruje pobrane dane, bez nowego zapytania', async () => {
        const queries = mockReport()
        const { result, rerender } = renderHookWithProviders(useCompletedReport, NO_FILTERS)
        await waitFor(() => expect(result.current.data?.totals.completedCount).toBe(4))

        rerender({ ...NO_FILTERS, userId: BARTEK.id })

        expect(result.current.data?.totals.completedCount).toBe(3)
        expect(result.current.isFetching).toBe(false)
        expect(queries).toHaveLength(1)
    })

    it('okres obejmuje cały dzień „do” w polskiej strefie', async () => {
        const queries = mockReport()
        const { result } = renderHookWithProviders(useCompletedReport, {
            ...NO_FILTERS, from: '2026-05-01', to: '2026-05-20', companyId: 'c1', projectId: 'p1',
        })
        await waitFor(() => expect(result.current.isSuccess).toBe(true))

        expect(queries).toEqual([
            { from: '2026-04-30T22:00:00.000Z', to: '2026-05-20T21:59:59.999Z', companyId: 'c1', projectId: 'p1' },
        ])
    })

    it('puste filtry nie trafiają do zapytania', async () => {
        const queries = mockReport()
        const { result } = renderHookWithProviders(useCompletedReport, NO_FILTERS)
        await waitFor(() => expect(result.current.isSuccess).toBe(true))

        expect(queries).toEqual([{}])
    })
})
