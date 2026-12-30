import { act, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { apiUrl, problem, respond } from '../../test/api'
import { makeProjectListItem, makeUserWorkload, makeWorkloadReport, paged } from '../../test/fixtures'
import { renderHookWithProviders } from '../../test/render'
import { server } from '../../test/server'
import { useWorkloadReport } from './useWorkloadReport'

const ANNA = makeUserWorkload('u1', 'Anna Testowa', { openHours: 30 })
const BARTEK = makeUserWorkload('u2', 'Bartek Nowak', { openHours: 12 })
const SHOP_REPORT = makeWorkloadReport({ projects: [{ projectId: 'p1', projectName: 'Sklep' }], usersWorkloads: [ANNA] })
const CRM_REPORT = makeWorkloadReport({ projects: [{ projectId: 'p2', projectName: 'CRM' }], usersWorkloads: [ANNA, BARTEK] })

const mockProjects = () =>
    respond('get', '/api/projects', paged([
        makeProjectListItem({ id: 'p1', name: 'Sklep' }),
        makeProjectListItem({ id: 'p2', name: 'CRM' }),
    ]))

const renderWorkload = () => renderHookWithProviders(() => useWorkloadReport(), undefined)

describe('useWorkloadReport', () => {
    it('łączy raporty wszystkich projektów w jeden', async () => {
        mockProjects()
        respond('get', '/api/reports/workload/p1', SHOP_REPORT)
        respond('get', '/api/reports/workload/p2', CRM_REPORT)
        const { result } = renderWorkload()

        await waitFor(() => expect(result.current.data).toBeDefined())

        expect(result.current.data?.projects.map((project) => project.projectName)).toEqual(['Sklep', 'CRM'])
        expect(result.current.data?.usersWorkloads.map((person) => person.userSummary.name)).toEqual(['Anna Testowa', 'Bartek Nowak'])
    })

    it('osoba z kilku projektów jest na liście raz, a jej godziny nie są sumowane', async () => {
        mockProjects()
        respond('get', '/api/reports/workload/p1', SHOP_REPORT)
        respond('get', '/api/reports/workload/p2', CRM_REPORT)
        const { result } = renderWorkload()

        await waitFor(() => expect(result.current.data).toBeDefined())

        const anna = result.current.data?.usersWorkloads.filter((person) => person.userSummary.id === 'u1')
        expect(anna).toHaveLength(1)
        expect(anna?.[0]?.openHours).toBe(30)
    })

    it('dopóki część raportów się ładuje, nie ma danych i isLoading jest true', async () => {
        mockProjects()
        let finishSecond = () => {}
        const secondReady = new Promise<void>((resolve) => { finishSecond = resolve })
        let firstSent = false
        server.use(
            http.get(apiUrl('/api/reports/workload/p1'), () => {
                firstSent = true
                return HttpResponse.json(SHOP_REPORT)
            }),
            http.get(apiUrl('/api/reports/workload/p2'), async () => {
                await secondReady
                return HttpResponse.json(CRM_REPORT)
            }),
        )
        const { result } = renderWorkload()

        await waitFor(() => expect(firstSent).toBe(true))
        expect(result.current).toMatchObject({ data: undefined, isLoading: true, isError: false })

        finishSecond()
        await waitFor(() => expect(result.current.data).toBeDefined())
        expect(result.current.isLoading).toBe(false)
    })

    it('błąd jednego raportu: brak danych i isError, a ponowienie pobiera tylko nieudany', async () => {
        mockProjects()
        let fail = true
        const requested: string[] = []
        server.use(
            http.get(apiUrl('/api/reports/workload/p1'), () => {
                requested.push('p1')
                return HttpResponse.json(SHOP_REPORT)
            }),
            http.get(apiUrl('/api/reports/workload/p2'), () => {
                requested.push('p2')
                return fail ? problem(500) : HttpResponse.json(CRM_REPORT)
            }),
        )
        const { result } = renderWorkload()

        await waitFor(() => expect(result.current).toMatchObject({ isError: true, isLoading: false }))
        expect(result.current.data).toBeUndefined()

        fail = false
        requested.length = 0
        act(() => result.current.refetch())

        await waitFor(() => expect(result.current.data).toBeDefined())
        expect(result.current.isError).toBe(false)
        expect(requested).toEqual(['p2'])
    })

    it('bez projektów: brak raportu, ale bez błędu', async () => {
        respond('get', '/api/projects', paged([]))
        const { result } = renderWorkload()

        await waitFor(() => expect(result.current.isLoading).toBe(false))
        expect(result.current).toMatchObject({ data: undefined, isError: false })
    })

    it('enabled: false – nic nie pobiera', () => {
        // Zapytanie bez podstawionej odpowiedzi oblałoby test (setup.ts).
        const { result } = renderHookWithProviders(() => useWorkloadReport({ enabled: false }), undefined)
        expect(result.current).toMatchObject({ data: undefined, isLoading: false, isError: false })
    })
})
