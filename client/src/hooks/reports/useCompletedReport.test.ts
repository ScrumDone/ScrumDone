import { waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl } from '../../test/api'
import { envelope, makeCompletedReport } from '../../test/fixtures'
import { renderHookWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { useCompletedReport, type CompletedReportFilters } from './useCompletedReport'

const NO_FILTERS: CompletedReportFilters = { from: '', to: '', companyId: '', projectId: '', userId: '' }
const REPORT = envelope(makeCompletedReport([]))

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
    it('wybrana osoba trafia do zapytania', async () => {
        const queries = mockReport()
        const { result } = renderHookWithProviders(useCompletedReport, { ...NO_FILTERS, userId: 'u1' })
        await waitFor(() => expect(result.current.isSuccess).toBe(true))

        expect(queries).toEqual([{ userId: 'u1' }])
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
