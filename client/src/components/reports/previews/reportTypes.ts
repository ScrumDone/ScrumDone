import type { ComponentType } from 'react'
import type { SprintScope } from '../../../hooks/reports/useReportSprint'
import ProjectStatusPreview from './ProjectStatusPreview'
import ProjectsAtRiskPreview from './ProjectsAtRiskPreview'
import ProjectsAtRiskReport from './ProjectsAtRiskReport'
import SprintSummaryPreview from './SprintSummaryPreview'
import SprintSummaryReport from './SprintSummaryReport'
import TeamWorkloadPreview from './TeamWorkloadPreview'
import TeamWorkloadReport from './TeamWorkloadReport'
import TeamVelocityPreview from './TeamVelocityPreview'
import CompletedWorkPreview from './CompletedWorkPreview'
import CompletedWorkReport from './CompletedWorkReport'
import TeamVelocityReport from './TeamVelocityReport'
import SprintPlanningPreview from './SprintPlanningPreview'
import SprintPlanningReport from './SprintPlanningReport'
import DeadlinesPreview from './DeadlinesPreview'

/** Identyfikatory typów raportów, używane też w adresie strony raportu. */
export type ReportTypeId =
    | 'ProjectStatus'
    | 'ProjectPortfolio'
    | 'SprintSummary'
    | 'TeamWorkload'
    | 'TeamVelocity'
    | 'CompletedWork'
    | 'SprintPlanning'
    | 'Deadlines'

/** Parametry z adresu raportu. Każdy raport bierze te, których potrzebuje. */
interface ReportParams {
    userIds: string[]
    projectId: string
    sprintId: string
    sprintCount: number
    /** Okres raportu „Co zostało zrobione”, yyyy-MM-dd. Pusty = bez ograniczenia. */
    from: string
    to: string
    companyId: string
    /** Jedna osoba. Pusty = wszystkie. */
    userId: string
}

/** Z ilu ostatnich sprintów można policzyć raport. */
export const SPRINT_COUNTS = [3, 6, 12]
export const DEFAULT_SPRINT_COUNT = 6

interface ReportTypeDefinition {
    id: ReportTypeId
    /** Nazwa na liście wyboru i w nagłówku raportu. */
    name: string
    /** Pytanie, na które raport odpowiada (podpis pod nazwą). */
    question: string
    /** Krótki opis pokazywany obok podglądu. */
    description: string
    /** Statyczny podgląd z przykładowymi danymi. Owijać w <ReportPreviewFrame>. */
    Preview: ComponentType
    /** Ten sam raport na danych z API. Brak = raport jest na razie tylko makietą. */
    Report?: ComponentType<ReportParams>
    /** Raport obejmuje wszystkie projekty, a wybiera się osoby. Brak = wybiera się jeden projekt. */
    selectsPeople?: boolean
    /** Raport obejmuje wszystkie aktywne projekty i nie ma czego wybierać. */
    selectsNothing?: boolean
    /** Raport dotyczy jednego sprintu z wybranego projektu. Wartość mówi, które sprinty są na liście. */
    selectsSprint?: SprintScope
    /** Raport liczy się z ostatnich N sprintów projektu, a N wybiera się w popupie. */
    selectsSprintCount?: boolean
    /** Zamiast projektu: okres, firma, projekt i osoba (każde poza okresem może być „wszystkie”). */
    selectsCompletedFilters?: boolean
}

export const REPORT_TYPES: ReportTypeDefinition[] = [
    {
        id: 'ProjectStatus',
        name: 'Status projektu',
        question: 'Jak idzie projekt i kiedy się skończy?',
        description:
            'Postęp projektu, otwarte zadania i ile z nich jest po terminie, planowany koniec i prognoza zakończenia z tempa zespołu i estymat. Do tego otwarte zadania, terminy na 30 dni i notatki o kliencie z okresu.',
        Preview: ProjectStatusPreview,
    },
    {
        id: 'ProjectPortfolio',
        name: 'Projekty zagrożone opóźnieniem',
        question: 'Które projekty są zagrożone opóźnieniem?',
        description:
            'Wszystkie aktywne projekty: jaka część czasu minęła i jaka część pracy jest zrobiona, planowany koniec i prognoza z estymat pozostałych zadań, z liczbą dni opóźnienia. Kolor to stan: zgodnie z planem, do obserwacji, zagrożony. Najbardziej zagrożone na górze.',
        Preview: ProjectsAtRiskPreview,
        Report: ProjectsAtRiskReport,
        selectsNothing: true,
    },
    {
        id: 'SprintSummary',
        name: 'Podsumowanie sprintu',
        question: 'Czy postępy zgadzają się z deklaracjami zespołu?',
        description:
            'Jeden sprint: ile zadań i godzin zaplanowano, ile zrobiono i ile jest po terminie. Pasek z podziałem zadań na statusy, burnup zestawiający zakres z wykonaną pracą dzień po dniu ze zmianami zakresu oraz lista niedokończonych zadań.',
        Preview: SprintSummaryPreview,
        Report: SprintSummaryReport,
        selectsSprint: 'started',
    },
    {
        id: 'TeamWorkload',
        name: 'Obciążenie zespołu',
        question: 'Kto ile ma pracy?',
        description:
            'Obciążenie wybranych osób ze wszystkich projektów, w podziale na projekty. Godziny z estymat zadań w trwających sprintach względem 40 h. Przeciążeni i osoby z wolnymi mocami wyróżnieni.',
        Preview: TeamWorkloadPreview,
        Report: TeamWorkloadReport,
        selectsPeople: true,
    },
    {
        id: 'TeamVelocity',
        name: 'Tempo zespołu i prognoza',
        question: 'Jak szybko pracujemy i kiedy skończymy?',
        description:
            'Godziny zaplanowane i zrobione w ostatnich zakończonych sprintach projektu oraz średnie, najniższe i najwyższe tempo. Do tego pozostały backlog, liczba sprintów do końca i prognoza zakończenia wobec planu.',
        Preview: TeamVelocityPreview,
        Report: TeamVelocityReport,
        selectsSprintCount: true,
    },
    {
        id: 'CompletedWork',
        name: 'Co zostało zrobione',
        question: 'Co zostało zrobione w danym okresie?',
        description:
            'Ukończone zadania z wybranego okresu, z filtrem firmy, projektu i osoby. Liczba zadań, suma estymat i liczba projektów, a pod spodem zadania w podziale na projekty: kto je zrobił, kiedy i ile godzin.',
        Preview: CompletedWorkPreview,
        Report: CompletedWorkReport,
        selectsCompletedFilters: true,
    },
    {
        id: 'SprintPlanning',
        name: 'Planowanie sprintu',
        question: 'Ile pracy realnie wziąć do następnego sprintu?',
        description:
            'Zalecany zakres godzin i średnia z poprzednich sprintów projektu, a obok godziny i liczba zadań w wybranym sprincie. Status pokazuje, czy sprint jest przeładowany, w normie, czy ma za mało pracy.',
        Preview: SprintPlanningPreview,
        Report: SprintPlanningReport,
        selectsSprint: 'upcoming',
        selectsSprintCount: true,
    },
    {
        id: 'Deadlines',
        name: 'Terminy',
        question: 'Co i kiedy trzeba oddać?',
        description:
            'Terminy zadań i końce sprintów w najbliższych 12 tygodniach, tydzień po tygodniu. Lista zadań po terminie i terminów na najbliższe 30 dni.',
        Preview: DeadlinesPreview,
    },
]

/** Typy do wyboru w popupie „Wygeneruj raport”. Makiety są pominięte, zostają jako wzór wyglądu kolejnych raportów. */
export const LIVE_REPORT_TYPES = REPORT_TYPES.filter((type) => type.Report)

export const getReportType = (id: ReportTypeId): ReportTypeDefinition =>
    REPORT_TYPES.find((t) => t.id === id) ?? (REPORT_TYPES[0] as ReportTypeDefinition)
