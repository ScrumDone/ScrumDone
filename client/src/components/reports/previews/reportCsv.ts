import type { TeamWorkload } from '../../../hooks/reports/useWorkloadReport'
import type {
    ProjectRiskStatus,
    ReportCompletedDto,
    ReportProjectsAtRiskDto,
    ReportSprintBurnupDto,
    ReportSprintsDto,
    ReportVelocityDto,
    SprintReportStatus,
    UserWorkloadStatus,
} from '../../../types/report'
import { csvDate, type CsvSection } from '../../../utils/csv'
import { byRisk } from './projectRisk'

// Sekcje CSV dla każdego raportu. Czyste funkcje: te same dane co na ekranie, ale wszystkie wiersze,
// także schowane pod „Pokaż wszystkie”. Teksty statusów jak w raportach.

const RISK_LABEL: Record<ProjectRiskStatus, string> = {
    AtRisk: 'Zagrożony',
    Watch: 'Do obserwacji',
    OnTrack: 'Zgodnie z planem',
    'No Schedule': 'Brak terminu',
}

const PLANNING_LABEL: Record<SprintReportStatus, string> = {
    Overloaded: 'Przeładowany',
    Underloaded: 'Za mało pracy',
    OK: 'W normie',
    'No Historical Data': 'Brak danych',
}

const WORKLOAD_LABEL: Record<UserWorkloadStatus, string> = {
    Overloaded: 'Przeciążony',
    Underloaded: 'Wolne moce',
    OK: 'W normie',
}

const sprintName = (name: string | null) => name || 'bez nazwy'

/** Początek dnia w lokalnej strefie, żeby porównywać same daty (jak w widoku podsumowania sprintu). */
const startOfDay = (date: string) => {
    const day = new Date(date)
    day.setHours(0, 0, 0, 0)
    return day.getTime()
}

/** Raport 1. Kolejność jak w tabeli: od najbardziej zagrożonych. */
export function projectsAtRiskCsv(report: ReportProjectsAtRiskDto): CsvSection[] {
    return [
        {
            title: `Projekty zagrożone opóźnieniem • ${csvDate(report.generatedAt)}`,
            header: [
                'Projekt',
                'Status',
                'Upływ czasu (%)',
                'Wykonana praca (%)',
                'Zrobione (h)',
                'Łącznie (h)',
                'Pozostało (h)',
                'Planowany koniec',
                'Prognoza',
                'Dni opóźnienia',
                'Zadania bez estymaty',
            ],
            rows: [...report.projects].sort(byRisk).map((p) => {
                const hasSchedule = p.status !== 'No Schedule'
                return [
                    p.name,
                    RISK_LABEL[p.status],
                    hasSchedule ? p.timeElapsedPct : null,
                    p.workDonePct,
                    p.doneHours,
                    p.totalHours,
                    p.remainingHours,
                    hasSchedule ? csvDate(p.plannedEndDate) : null,
                    csvDate(p.forecastEndDate),
                    p.delayDays,
                    p.unestimatedCount,
                ]
            }),
        },
    ]
}

/** Raport 2. */
export function sprintSummaryCsv(report: ReportSprintBurnupDto): CsvSection[] {
    const name = sprintName(report.sprint.name)
    // Jak na wykresie: dni po dacie wygenerowania raportu jeszcze nie nadeszły, więc „Wykonano” jest puste, a nie 0.
    const generatedDay = startOfDay(report.generatedAt)
    return [
        {
            title: `Podsumowanie sprintu – ${name} • ${report.project.name} • ${csvDate(report.sprint.startDate)} – ${csvDate(report.sprint.endDate)}`,
            header: ['Miara', 'Zadania', 'Godziny'],
            rows: [
                ['Zaplanowano', report.planned.count, report.planned.hours],
                ['Zrobiono', report.done.count, report.done.hours],
                ['Realizacja planu (%)', report.completionPct, null],
                ['Po terminie', report.overdueCount, null],
            ],
        },
        {
            title: 'Statusy',
            header: ['Status', 'Zadania'],
            rows: report.statusBreakdown.map((s) => [s.name, s.count]),
        },
        {
            title: 'Burnup',
            header: ['Dzień', 'Data', 'Zakres (h)', 'Wykonano (h)'],
            rows: report.burnup.map((p) => [
                p.day,
                csvDate(p.date),
                p.scopeHours,
                startOfDay(p.date) <= generatedDay ? p.doneHours : null,
            ]),
        },
        {
            title: 'Niedokończone',
            header: ['Zadanie', 'Status', 'Priorytet', 'Termin', 'Po terminie'],
            rows: report.unfinished.map((a) => [a.name, a.status.name, a.priority?.name, csvDate(a.dueDate), a.isOverdue]),
        },
    ]
}

/** Raport 3. */
export function teamVelocityCsv(report: ReportVelocityDto): CsvSection[] {
    return [
        {
            title: `Tempo zespołu i prognoza • ${report.project.name} • ${csvDate(report.createdAt)}`,
            header: ['Miara', 'Wartość'],
            rows: [
                ['Średnie tempo (h / sprint)', report.averageVelocityHours],
                ['Najniższe tempo (h)', report.minVelocityHours],
                ['Najwyższe tempo (h)', report.maxVelocityHours],
                ['Pozostały backlog (h)', report.backlogRemainingHours],
                ['Sprintów do końca', report.forecastFinishDate ? report.sprintsRemaining : null],
                ['Długość sprintu (dni)', report.sprintLengthDays],
                ['Planowany koniec', csvDate(report.expectedFinishDate)],
                ['Prognozowany koniec', csvDate(report.forecastFinishDate)],
                ['Opóźnienie (dni, ujemne = przed terminem)', report.delayDays],
            ],
        },
        {
            title: 'Sprinty',
            header: ['Sprint', 'Początek', 'Koniec', 'Zaplanowano (h)', 'Zrobiono (h)'],
            rows: report.sprints.map((s) => [sprintName(s.name), csvDate(s.startDate), csvDate(s.endDate), s.plannedHours, s.doneHours]),
        },
    ]
}

/** Raport 4. Data przy zadaniu to updatedAt – endpoint nie zwraca daty ukończenia (tak jak na ekranie). */
export function completedWorkCsv(report: ReportCompletedDto, personName?: string): CsvSection[] {
    const { from, to } = report.period
    return [
        {
            title: 'Co zostało zrobione',
            header: ['Filtr / miara', 'Wartość'],
            rows: [
                ['Od', csvDate(from) || 'bez ograniczenia'],
                ['Do', csvDate(to) || 'bez ograniczenia'],
                ['Firma', report.scope.companyName ?? 'wszystkie'],
                ['Projekt', report.scope.projectName ?? 'wszystkie'],
                ['Osoba', personName ?? 'wszystkie'],
                ['Ukończone zadania', report.totals.completedCount],
                ['Suma estymat (h)', report.totals.estimateHours],
                ['Projekty', report.totals.projectCount],
            ],
        },
        {
            title: 'Zadania',
            header: ['Projekt', 'Zadanie', 'Osoby', 'Data ostatniej zmiany', 'Estymata (h)'],
            rows: report.projects.flatMap((project) =>
                project.assignments.map((a) => [
                    project.name,
                    a.name,
                    a.assignees.map((person) => person.name).join(', '),
                    csvDate(a.updatedAt),
                    a.timeEstimate,
                ]),
            ),
        },
    ]
}

/** Raport 5. */
export function sprintPlanningCsv(report: ReportSprintsDto): CsvSection[] {
    return [
        {
            title: `Planowanie sprintu – ${sprintName(report.sprint.name)} • ${report.project.name} • ${csvDate(report.createdAt)}`,
            header: ['Miara', 'Wartość'],
            rows: [
                ['Zalecany zakres od (h)', report.recommendedMinHours],
                ['Zalecany zakres do (h)', report.recommendedMaxHours],
                ['Średnia z poprzednich sprintów (h)', report.averageSprintHours],
                ['Zaplanowano (h)', report.plannedHours],
                ['Zaplanowane zadania', report.plannedCount],
                ['Status', PLANNING_LABEL[report.status]],
                ['Ponad zalecany zakres (h)', report.overloadHours],
            ],
        },
        {
            title: 'Poprzednie sprinty (od najnowszego)',
            header: ['Sprint', 'Zrobiono (h)'],
            rows: report.pastSprints.map((s) => [sprintName(s.name), s.totalHours]),
        },
    ]
}

/** Raport 6. Osoby od najbardziej obciążonych, jak na ekranie. Pod każdą osobą jej projekty. */
export function teamWorkloadCsv(report: TeamWorkload): CsvSection[] {
    const people = [...report.usersWorkloads].sort((a, b) => b.openHours - a.openHours)
    return [
        {
            title: `Obciążenie zespołu • pojemność sprintu ${report.capacityHours} h`,
            header: ['Osoba', 'Projekt', 'Godziny', 'Zadania', 'Status'],
            rows: people.flatMap((person) => [
                [person.userSummary.name, 'razem', person.openHours, person.openCount, WORKLOAD_LABEL[person.userStatus]],
                ...person.byProject
                    .filter((project) => project.hours > 0 || project.count > 0)
                    .map((project) => [person.userSummary.name, project.projectName, project.hours, project.count, null]),
            ]),
        },
    ]
}
