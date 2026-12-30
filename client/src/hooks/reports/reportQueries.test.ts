import { act, waitFor } from '@testing-library/react'
import { http, HttpResponse, type JsonBodyType } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, respond } from '../../test/api'
import { makeBurnupReport, makePlanningReport, makeProjectListItem, makeVelocityReport, paged } from '../../test/fixtures'
import { renderHookWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { useReportProject } from './useReportProject'
import { useSprintBurnupReport } from './useSprintBurnupReport'
import { useSprintPlanningReport } from './useSprintPlanningReport'
import { useVelocityReport } from './useVelocityReport'

describe('useReportProject', () => {
    it('domyślnie pierwszy projekt z listy, a po wyborze – wybrany', async () => {
        respond('get', '/api/projects', paged([makeProjectListItem({ id: 'p1' }), makeProjectListItem({ id: 'p2' })]))
        const { result } = renderHookWithProviders(() => useReportProject(), undefined)
        expect(result.current.projectId).toBe('')

        await waitFor(() => expect(result.current.projectId).toBe('p1'))
        act(() => result.current.setProjectId('p2'))

        expect(result.current.projectId).toBe('p2')
    })
})

type ReportCase = {
    name: string
    useReport: (id: string) => { data: unknown; fetchStatus: string }
    path: string
    search: string
    report: JsonBodyType
}

describe('Hooki pobierające jeden raport', () => {
    const cases: ReportCase[] = [
        {
            name: 'useVelocityReport',
            useReport: (id: string) => useVelocityReport(id, 6),
            path: '/api/reports/sprints-velocity/id-1',
            search: '?nPastSprints=6',
            report: makeVelocityReport(),
        },
        {
            name: 'useSprintPlanningReport',
            useReport: (id: string) => useSprintPlanningReport(id, 3),
            path: '/api/reports/sprints/id-1',
            search: '?nPastSprints=3',
            report: makePlanningReport(),
        },
        {
            name: 'useSprintBurnupReport',
            useReport: (id: string) => useSprintBurnupReport(id),
            path: '/api/reports/burnup-report/id-1',
            search: '',
            report: makeBurnupReport(),
        },
    ]

    it.each(cases)('$name: pyta właściwy adres i zwraca raport', async ({ useReport, path, search, report }) => {
        const searches: string[] = []
        server.use(
            http.get(apiUrl(path), ({ request }) => {
                searches.push(new URL(request.url).search)
                return HttpResponse.json(report)
            }),
        )
        const { result } = renderHookWithProviders(useReport, 'id-1')

        await waitFor(() => expect(result.current.data).toEqual(report))
        expect(searches).toEqual([search])
    })

    it.each(cases)('$name: bez id nie wysyła zapytania', ({ useReport }) => {
        // Zapytanie bez podstawionej odpowiedzi oblałoby test (setup.ts).
        const { result } = renderHookWithProviders(useReport, '')
        expect(result.current.fetchStatus).toBe('idle')
    })
})
