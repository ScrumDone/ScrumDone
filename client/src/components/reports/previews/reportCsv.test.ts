import { describe, expect, it } from 'vitest'
import type { ProjectAtRiskItem, ReportProjectsAtRiskDto, ReportSprintBurnupDto } from '../../../types/report'
import { byRisk } from './projectRisk'
import { projectsAtRiskCsv, sprintSummaryCsv } from './reportCsv'

const project = (overrides: Partial<ProjectAtRiskItem>): ProjectAtRiskItem => ({
    projectId: overrides.name ?? 'p',
    name: 'Projekt',
    hexColor: '#0072B2',
    startDate: '2026-05-01',
    plannedEndDate: '2026-06-01',
    timeElapsedPct: 50,
    workDonePct: 50,
    doneHours: 10,
    totalHours: 20,
    remainingHours: 10,
    forecastEndDate: '2026-06-01',
    delayDays: 0,
    status: 'OnTrack',
    unestimatedCount: 0,
    ...overrides,
})

describe('Projekty zagrożone – kolejność', () => {
    it('najpierw status (zagrożone na górze), potem dni opóźnienia, potem przewaga czasu nad pracą, na końcu nazwa', () => {
        const items = [
            project({ name: 'Bez terminu', status: 'No Schedule' }),
            project({ name: 'Obserwacja z dużym opóźnieniem', status: 'Watch', delayDays: 30 }),
            project({ name: 'Zagrożony mało', status: 'AtRisk', delayDays: 2 }),
            project({ name: 'Zagrożony bardzo', status: 'AtRisk', delayDays: 9 }),
            project({ name: 'B w planie', status: 'OnTrack' }),
            project({ name: 'A w planie, czas ucieka', status: 'OnTrack', timeElapsedPct: 80, workDonePct: 40 }),
            project({ name: 'A w planie', status: 'OnTrack' }),
        ]

        expect([...items].sort(byRisk).map((p) => p.name)).toEqual([
            'Zagrożony bardzo',
            'Zagrożony mało',
            'Obserwacja z dużym opóźnieniem',
            'A w planie, czas ucieka',
            'A w planie',
            'B w planie',
            'Bez terminu',
        ])
    })

    it('CSV: polskie statusy, posortowane wiersze, puste upływ czasu i planowany koniec dla projektów bez terminu', () => {
        const report: ReportProjectsAtRiskDto = {
            generatedAt: '2026-05-20T10:00:00Z',
            summary: { atRisk: 1, watch: 0, onTrack: 0 },
            projects: [
                project({ name: 'Bez terminu', status: 'No Schedule', timeElapsedPct: 0, plannedEndDate: '0001-01-01', forecastEndDate: null }),
                project({ name: 'Zagrożony', status: 'AtRisk', delayDays: 5, forecastEndDate: '2026-06-06' }),
            ],
        }

        const [section] = projectsAtRiskCsv(report)

        expect(section?.title).toBe('Projekty zagrożone opóźnieniem • 2026-05-20')
        expect(section?.header).toHaveLength(11)
        expect(section?.rows).toEqual([
            ['Zagrożony', 'Zagrożony', 50, 50, 10, 20, 10, '2026-06-01', '2026-06-06', 5, 0],
            ['Bez terminu', 'Brak terminu', null, 50, 10, 20, 10, null, '', 0, 0],
        ])
    })
})

describe('Podsumowanie sprintu – CSV', () => {
    const report: ReportSprintBurnupDto = {
        sprint: { id: 's1', name: null, startDate: '2026-05-18', endDate: '2026-05-21' },
        project: { id: 'p1', name: 'Sklep' },
        generatedAt: '2026-05-19T15:00:00Z',
        planned: { count: 4, hours: 16 },
        done: { count: 1, hours: 4 },
        completionPct: 25,
        overdueCount: 1,
        statusBreakdown: [{ statusId: 'a', name: 'Zrobione', hexColor: '#0f0', count: 1 }],
        burnup: [
            { day: 1, date: '2026-05-18', scopeHours: 16, doneHours: 0 },
            { day: 2, date: '2026-05-19', scopeHours: 16, doneHours: 4 },
            { day: 3, date: '2026-05-20', scopeHours: 16, doneHours: 4 },
            { day: 4, date: '2026-05-21', scopeHours: 16, doneHours: 4 },
        ],
        scopeChanges: [],
        unfinished: [
            { id: 't1', name: 'Koszyk', status: { name: 'W trakcie', hexColor: '#00f' }, priority: null, dueDate: '2026-05-18', isOverdue: true },
        ],
        unfinishedTotal: 1,
    }

    it('cztery sekcje w kolejności z ekranu; sprint bez nazwy jako „bez nazwy”', () => {
        const sections = sprintSummaryCsv(report)

        expect(sections.map((s) => s.title)).toEqual([
            'Podsumowanie sprintu – bez nazwy • Sklep • 2026-05-18 – 2026-05-21',
            'Statusy',
            'Burnup',
            'Niedokończone',
        ])
        expect(sections[0]?.rows[0]).toEqual(['Zaplanowano', 4, 16])
        expect(sections[3]?.rows).toEqual([['Koszyk', 'W trakcie', undefined, '2026-05-18', true]])
    })

    it('burnup: „Wykonano” puste dla dni po dacie wygenerowania raportu (a nie powtórzone ostatnie 4 h)', () => {
        const burnup = sprintSummaryCsv(report)[2]

        expect(burnup?.rows.map((row) => row[3])).toEqual([0, 4, null, null])
        expect(burnup?.rows.map((row) => row[2])).toEqual([16, 16, 16, 16])
    })
})
