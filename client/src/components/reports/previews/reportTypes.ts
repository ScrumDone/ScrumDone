import type { ComponentType } from 'react'
import ProjectStatusPreview from './ProjectStatusPreview'
import ProjectPortfolioPreview from './ProjectPortfolioPreview'
import SprintSummaryPreview from './SprintSummaryPreview'
import TeamWorkloadPreview from './TeamWorkloadPreview'
import TeamWorkloadReport from './TeamWorkloadReport'
import DeadlinesPreview from './DeadlinesPreview'

/** Identyfikatory typów raportów. Wartości odpowiadają enumowi ReportType na backendzie. */
export type ReportTypeId = 'ProjectStatus' | 'ProjectPortfolio' | 'SprintSummary' | 'TeamWorkload' | 'Deadlines'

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
    Report?: ComponentType<{ userIds: string[] }>
    /** Raport obejmuje wszystkie projekty, a wybiera się osoby. Brak = wybiera się jeden projekt. */
    selectsPeople?: boolean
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
        name: 'Portfel projektów',
        question: 'Które projekty są zagrożone opóźnieniem?',
        description:
            'Wszystkie projekty z kondycją (dobrze / uwaga / zagrożony) i jej powodem, postępem, zadaniami po terminie, porównaniem czasu z wykonaną pracą i prognozą. Najbardziej zagrożone na górze.',
        Preview: ProjectPortfolioPreview,
    },
    {
        id: 'SprintSummary',
        name: 'Podsumowanie sprintu',
        question: 'Czy postępy zgadzają się z deklaracjami zespołu?',
        description:
            'Co zrobiono w sprincie, co jest w toku, co czeka na kogoś i co jest po terminie. Najbliższe terminy i zalecany zakres pracy na następny sprint z sygnałem przeładowania.',
        Preview: SprintSummaryPreview,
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
