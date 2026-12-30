import { waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl } from '../../test/api'
import { envelope, makeWorkloadReport } from '../../test/fixtures'
import { renderHookWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { useWorkloadReport } from './useWorkloadReport'

describe('useWorkloadReport', () => {
    it.each([
        { name: 'wszystkie osoby: bez userIds', userIds: [], sent: [] },
        { name: 'wybrane osoby: każda jako osobny parametr', userIds: ['u1', 'u2'], sent: ['u1', 'u2'] },
    ])('$name', async ({ userIds, sent }) => {
        const requests: string[][] = []
        const report = envelope(makeWorkloadReport())
        server.use(
            http.get(apiUrl('/api/reports/workload'), ({ request }) => {
                requests.push(new URL(request.url).searchParams.getAll('userIds'))
                return HttpResponse.json(report)
            }),
        )
        const { result } = renderHookWithProviders(useWorkloadReport, userIds)

        await waitFor(() => expect(result.current.data).toEqual(report))
        expect(requests).toEqual([sent])
    })
})
