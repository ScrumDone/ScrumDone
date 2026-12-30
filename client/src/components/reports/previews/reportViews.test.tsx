import type { ReactElement } from 'react'
import { screen, within } from '@testing-library/react'
import { http, HttpResponse, type JsonBodyType } from 'msw'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { apiUrl, problem, respond } from '../../../test/api'
import {
    makeBurnupReport,
    makeCompletedAssignment,
    makeCompletedReport,
    makePlanningReport,
    makeProjectListItem,
    makeUnfinished,
    makeUserWorkload,
    makeVelocityReport,
    makeWorkloadReport,
    paged,
} from '../../../test/fixtures'
import { renderWithProviders } from '../../../test/render'
import { server } from '../../../test/server'
import type { ReportSprintsDto, SprintReportStatus } from '../../../types/report'
import CompletedWorkReport from './CompletedWorkReport'
import CompletedWorkView from './CompletedWorkView'
import SprintPlanningReport from './SprintPlanningReport'
import SprintPlanningView from './SprintPlanningView'
import SprintSummaryReport from './SprintSummaryReport'
import SprintSummaryView from './SprintSummaryView'
import TeamVelocityReport from './TeamVelocityReport'
import TeamVelocityView from './TeamVelocityView'
import TeamWorkloadReport from './TeamWorkloadReport'

// Wnętrza wykresów nie sprawdzamy: jsdom nie liczy rozmiarów, więc Recharts nic w nich nie rysuje.

/** Kafelek z liczbą o podanym podpisie. */
const kpi = (label: string) => screen.getByText(label).parentElement!

// Zadania ponad limit ukrywa klasa Tailwinda, a testy nie wczytują CSS. Ta jedna reguła pozwala sprawdzić, co widać.
let hiddenStyle: HTMLStyleElement
beforeEach(() => {
    hiddenStyle = document.createElement('style')
    hiddenStyle.textContent = '.hidden { display: none }'
    document.head.append(hiddenStyle)
})
afterEach(() => hiddenStyle.remove())

describe('Podsumowanie sprintu', () => {
    it('pokazuje liczby sprintu i niedokończone zadania ze statusem albo „po terminie”', () => {
        renderWithProviders(
            <SprintSummaryView
                report={makeBurnupReport({
                    overdueCount: 1,
                    unfinished: [
                        makeUnfinished({ name: 'Płatności', isOverdue: true, priority: { name: 'Wysoki', hexColor: '#EF4444' } }),
                        makeUnfinished({ name: 'Koszyk' }),
                    ],
                    unfinishedTotal: 2,
                })}
            />,
        )

        expect(screen.getByText('Podsumowanie sprintu – Sprint 7')).toBeInTheDocument()
        expect(kpi('Zaplanowano')).toHaveTextContent('8 zad. • 40 h')
        expect(kpi('Zrobiono')).toHaveTextContent('5 zad. • 26 h')
        expect(kpi('Realizacja planu')).toHaveTextContent('65%')
        expect(kpi('Po terminie')).toHaveTextContent('1')
        expect(screen.getByText('Płatności').closest('li')).toHaveTextContent('po terminie • Wysoki')
        expect(screen.getByText('Koszyk').closest('li')).toHaveTextContent('In Progress')
    })

    it('powyżej 5 niedokończonych resztę odsłania „Pokaż wszystkie”', async () => {
        const unfinished = [1, 2, 3, 4, 5, 6].map((n) => makeUnfinished({ name: `Zadanie ${n}` }))
        const { user } = renderWithProviders(<SprintSummaryView report={makeBurnupReport({ unfinished, unfinishedTotal: 6 })} />)

        expect(screen.getByText('Zadanie 5')).toBeVisible()
        expect(screen.getByText('Zadanie 6')).not.toBeVisible()

        await user.click(screen.getByRole('button', { name: 'Pokaż wszystkie (6)' }))
        expect(screen.getByText('Zadanie 6')).toBeVisible()

        await user.click(screen.getByRole('button', { name: 'Pokaż mniej' }))
        expect(screen.getByText('Zadanie 6')).not.toBeVisible()
    })

    it('sprint bez zadań: komunikat zamiast paska statusów', () => {
        renderWithProviders(<SprintSummaryView report={makeBurnupReport({ statusBreakdown: [] })} />)
        expect(screen.getByText('W sprincie nie ma jeszcze zadań.')).toBeInTheDocument()
    })
})

describe('Tempo zespołu i prognoza', () => {
    it.each([
        { title: 'opóźnienie', overrides: { delayDays: 5 }, expected: 'opóźnienie 5 dni' },
        { title: 'przed planem', overrides: { delayDays: -1 }, expected: '1 dzień przed planem' },
        { title: 'zgodnie z planem', overrides: { delayDays: 0 }, expected: 'zgodnie z planem' },
        { title: 'brak tempa', overrides: { forecastFinishDate: null, delayDays: null }, expected: 'brak tempa do wyliczenia' },
        { title: 'brak terminu w projekcie', overrides: { expectedFinishDate: null, delayDays: null }, expected: 'brak planowanej daty' },
        { title: 'pusty backlog', overrides: { backlogRemainingHours: 0 }, expected: 'nie ma pracy z estymatą' },
    ])('prognoza – $title', ({ overrides, expected }) => {
        renderWithProviders(<TeamVelocityView report={makeVelocityReport(overrides)} />)
        expect(kpi('Prognoza końca')).toHaveTextContent(expected)
    })

    it('pokazuje średnie, najniższe i najwyższe tempo oraz backlog', () => {
        renderWithProviders(<TeamVelocityView report={makeVelocityReport()} />)

        expect(kpi('Średnie tempo na sprint')).toHaveTextContent('30 h')
        expect(kpi('Średnie tempo na sprint')).toHaveTextContent('min 25 h • max 35 h')
        expect(kpi('Pozostały backlog')).toHaveTextContent('60 h')
        expect(kpi('Pozostały backlog')).toHaveTextContent('2 sprinty do końca')
    })

    it('brak zakończonych sprintów: „—” zamiast tempa i wyjaśnienie zamiast wykresu', () => {
        renderWithProviders(<TeamVelocityView report={makeVelocityReport({ sprints: [], averageVelocityHours: 0 })} />)

        expect(kpi('Średnie tempo na sprint')).toHaveTextContent('—')
        expect(screen.getByText(/Projekt nie ma jeszcze zakończonych sprintów/)).toBeInTheDocument()
    })
})

describe('Planowanie sprintu', () => {
    it.each<{ status: SprintReportStatus; overrides: Partial<ReportSprintsDto>; value: string; sub: string }>([
        { status: 'OK', overrides: {}, value: 'W normie', sub: 'mieści się w zalecanym zakresie' },
        { status: 'Overloaded', overrides: { plannedHours: 48, overloadHours: 8 }, value: 'Przeładowany', sub: '8 h ponad zalecany zakres' },
        { status: 'Underloaded', overrides: { plannedHours: 20 }, value: 'Za mało pracy', sub: '10 h poniżej zalecanego zakresu' },
        { status: 'No Historical Data', overrides: { pastSprints: [] }, value: 'Brak danych', sub: 'brak historii do porównania' },
    ])('status $status: „$value”', ({ status, overrides, value, sub }) => {
        renderWithProviders(<SprintPlanningView report={makePlanningReport({ status, ...overrides })} />)

        expect(kpi('Status')).toHaveTextContent(value)
        expect(kpi('Status')).toHaveTextContent(sub)
    })

    it('z historią pokazuje zalecany zakres i średnią', () => {
        renderWithProviders(<SprintPlanningView report={makePlanningReport()} />)

        expect(kpi('Zalecany zakres')).toHaveTextContent('30–40 h')
        expect(kpi('Średnio na sprint')).toHaveTextContent('35 h')
    })

    it('bez poprzednich sprintów: „—” zamiast zakresu i wyjaśnienie zamiast wykresu', () => {
        renderWithProviders(<SprintPlanningView report={makePlanningReport({ status: 'No Historical Data', pastSprints: [] })} />)

        expect(kpi('Zalecany zakres')).toHaveTextContent('—')
        expect(screen.getByText('Przed tym sprintem nie było innych, więc nie ma z czym porównać.')).toBeInTheDocument()
        expect(screen.queryByText('Zaplanowana praca na tle zalecanego zakresu')).not.toBeInTheDocument()
    })
})

describe('Co zostało zrobione', () => {
    it('pokazuje sumy i zadania w swoich projektach, także nieprzypisane', () => {
        const report = makeCompletedReport([
            {
                id: 'p1',
                name: 'Sklep',
                assignments: [makeCompletedAssignment({ name: 'Koszyk', timeEstimate: 5, assignees: [{ id: 'u1', name: 'Anna Testowa' }] })],
            },
            { id: 'p2', name: 'CRM', assignments: [makeCompletedAssignment({ name: 'Import' })] },
        ])
        renderWithProviders(<CompletedWorkView report={report} />)

        expect(kpi('Ukończone zadania')).toHaveTextContent('2')
        expect(kpi('Suma estymat')).toHaveTextContent('5 h')
        const shop = screen.getByText('Sklep').closest('section')!
        const crm = screen.getByText('CRM').closest('section')!
        expect(within(shop).getByText('Koszyk').closest('li')).toHaveTextContent('Anna Testowa')
        expect(within(crm).getByText('Import').closest('li')).toHaveTextContent('nieprzypisane')
        expect(screen.queryByRole('button', { name: /Pokaż wszystkie/ })).not.toBeInTheDocument()
    })

    it('powyżej 3 zadań w projekcie resztę odsłania „Pokaż wszystkie”', async () => {
        const assignments = [1, 2, 3, 4].map((n) => makeCompletedAssignment({ name: `Zadanie ${n}` }))
        const { user } = renderWithProviders(<CompletedWorkView report={makeCompletedReport([{ id: 'p1', name: 'Sklep', assignments }])} />)

        expect(screen.getByText('Zadanie 3')).toBeVisible()
        expect(screen.getByText('Zadanie 4')).not.toBeVisible()

        await user.click(screen.getByRole('button', { name: 'Pokaż wszystkie 4 zadania' }))
        expect(screen.getByText('Zadanie 4')).toBeVisible()
    })

    it('okres bez ukończonych zadań: komunikat', () => {
        renderWithProviders(<CompletedWorkView report={makeCompletedReport([])} />)
        expect(screen.getByText('W tym okresie nie ukończono żadnych zadań.')).toBeInTheDocument()
    })
})

describe('Obciążenie zespołu', () => {
    function mockWorkload() {
        respond('get', '/api/projects', paged([makeProjectListItem({ id: 'p1', name: 'Sklep' })]))
        respond('get', '/api/reports/workload/p1', makeWorkloadReport({
            usersWorkloads: [
                makeUserWorkload('u1', 'Anna Testowa', { openHours: 10, userStatus: 'Underloaded' }),
                makeUserWorkload('u2', 'Bartek Nowak', { openHours: 52, userStatus: 'Overloaded' }),
                makeUserWorkload('u3', 'Celina Lis', { openHours: 38 }),
            ],
        }))
    }
    // Wiersz osoby poznajemy po pasku z godzinami w projektach (role="img").
    const rows = () => screen.getAllByRole('img', { name: /Sklep/ }).map((bar) => bar.closest('li')!)

    it('osoby od najbardziej obciążonej oraz podsumowanie przeciążonych i wolnych mocy', async () => {
        mockWorkload()
        renderWithProviders(<TeamWorkloadReport userIds={[]} />)

        expect(await screen.findByText(/Przeciążony:/)).toHaveTextContent('Bartek Nowak (+12 h ponad pojemność)')
        expect(screen.getByText(/Wolne moce:/)).toHaveTextContent('Anna Testowa (ok. 30 h)')
        const [first, second, third] = rows()
        expect(first).toHaveTextContent('Bartek Nowak')
        expect(second).toHaveTextContent('Celina Lis')
        expect(third).toHaveTextContent('Anna Testowa')
    })

    it('wybrane osoby: raport pokazuje tylko je', async () => {
        mockWorkload()
        renderWithProviders(<TeamWorkloadReport userIds={['u3']} />)

        expect(await screen.findByText('Celina Lis')).toBeInTheDocument()
        expect(rows()).toHaveLength(1)
        expect(screen.queryByText(/Bartek Nowak/)).not.toBeInTheDocument()
    })

    it('brak projektów: komunikat', async () => {
        respond('get', '/api/projects', paged([]))
        renderWithProviders(<TeamWorkloadReport userIds={[]} />)

        expect(await screen.findByText('Nie ma jeszcze żadnego projektu.')).toBeInTheDocument()
    })
})

describe('Ładowanie i błąd raportu', () => {
    const cases: { name: string; ui: ReactElement; path: string; report: JsonBodyType; loaded: string }[] = [
        {
            name: 'Podsumowanie sprintu',
            ui: <SprintSummaryReport sprintId="s1" />,
            path: '/api/reports/burnup-report/s1',
            report: makeBurnupReport(),
            loaded: 'Realizacja planu',
        },
        {
            name: 'Tempo zespołu',
            ui: <TeamVelocityReport projectId="p1" sprintCount={6} />,
            path: '/api/reports/sprints-velocity/p1',
            report: makeVelocityReport(),
            loaded: 'Prognoza końca',
        },
        {
            name: 'Planowanie sprintu',
            ui: <SprintPlanningReport sprintId="s3" sprintCount={6} />,
            path: '/api/reports/sprints/s3',
            report: makePlanningReport(),
            loaded: 'Zalecany zakres',
        },
        {
            name: 'Co zostało zrobione',
            ui: <CompletedWorkReport from="" to="" companyId="" projectId="" userId="" />,
            path: '/api/reports/completed-report',
            report: makeCompletedReport([]),
            loaded: 'Ukończone zadania',
        },
        {
            name: 'Obciążenie zespołu',
            ui: <TeamWorkloadReport userIds={[]} />,
            path: '/api/reports/workload/p1',
            report: makeWorkloadReport({ usersWorkloads: [makeUserWorkload('u1', 'Anna Testowa')] }),
            loaded: 'Anna Testowa',
        },
    ]

    it.each(cases)('$name: ładowanie, błąd, a „Spróbuj ponownie” wczytuje raport', async ({ ui, path, report, loaded }) => {
        // Listy pomocnicze: projekty dla obciążenia, osoby dla „Co zostało zrobione”.
        respond('get', '/api/projects', paged([makeProjectListItem({ id: 'p1' })]))
        respond('get', '/api/users', paged([]))
        let fail = true
        server.use(http.get(apiUrl(path), () => (fail ? problem(500) : HttpResponse.json(report))))
        const { user } = renderWithProviders(ui)

        expect(screen.getByRole('status')).toHaveTextContent('Ładowanie raportu...')
        expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się wczytać raportu.')

        fail = false
        await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
        expect(await screen.findByText(loaded)).toBeInTheDocument()
    })

    it.each([
        { name: 'Podsumowanie sprintu', ui: <SprintSummaryReport sprintId="" />, missing: 'sprintu' },
        { name: 'Planowanie sprintu', ui: <SprintPlanningReport sprintId="" sprintCount={6} />, missing: 'sprintu' },
        { name: 'Tempo zespołu', ui: <TeamVelocityReport projectId="" sprintCount={6} />, missing: 'projektu' },
    ])('$name: brak id w linku – komunikat, co zrobić', ({ ui, missing }) => {
        renderWithProviders(ui)
        expect(screen.getByText(`W linku brakuje ${missing}. Wygeneruj raport ponownie.`)).toBeInTheDocument()
    })
})
