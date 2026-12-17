import React from 'react'
import type { ReportVelocityDto } from '../../../types/report'
import AppBarChart from '../../charts/AppBarChart'
import { formatValue, type ChartSeries } from '../../charts/chartTheme'
import { Kpi, KpiRow, PreviewCard } from './ReportPreviewParts'

type SprintRow = ReportVelocityDto['sprints'][number]

const series: ChartSeries<SprintRow>[] = [
    { dataKey: 'plannedHours', label: 'zaplanowane' },
    { dataKey: 'doneHours', label: 'zrobione' },
]

/** Tyle znaków mieści się łącznie pod wykresem w stałej szerokości raportu. Pełna nazwa sprintu jest w dymku. */
const AXIS_LABEL_CHARACTERS = 125

const formatDate = (date: string) =>
    new Date(date).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' })

const pluralRules = new Intl.PluralRules('pl-PL')

function formatCount(count: number, one: string, few: string, many: string) {
    const rule = pluralRules.select(count)
    return `${count} ${rule === 'one' ? one : rule === 'few' ? few : many}`
}

const formatDays = (days: number) => formatCount(days, 'dzień', 'dni', 'dni')

/** Kafelek „Prognoza końca”: data i porównanie z planem albo powód, dla którego daty nie ma. */
function getForecast(report: ReportVelocityDto): React.ComponentProps<typeof Kpi> {
    const label = 'Prognoza końca'

    // Backend podaje wtedy dzisiejszą datę, co sugerowałoby, że projekt kończy się dzisiaj.
    if (report.backlogRemainingHours === 0) return { label, value: '—', sub: 'nie ma pracy z estymatą' }
    if (!report.forecastFinishDate) return { label, value: '—', sub: 'brak tempa do wyliczenia' }

    const value = `ok. ${formatDate(report.forecastFinishDate)}`
    const { delayDays } = report
    if (delayDays === null) return { label, value, sub: 'brak planowanej daty' }
    if (delayDays > 0) return { label, value, sub: `opóźnienie ${formatDays(delayDays)}`, tone: 'red', subTone: 'red' }
    if (delayDays < 0) return { label, value, sub: `${formatDays(-delayDays)} przed planem`, tone: 'green', subTone: 'green' }
    return { label, value, sub: 'zgodnie z planem', tone: 'green', subTone: 'green' }
}

function getBacklogNote(report: ReportVelocityDto) {
    if (report.backlogRemainingHours === 0) return 'nie ma pracy z estymatą'
    if (!report.forecastFinishDate) return 'liczba sprintów nieznana'
    return `${formatCount(report.sprintsRemaining, 'sprint', 'sprinty', 'sprintów')} do końca (po ${formatDays(report.sprintLengthDays)})`
}

/** Wygląd raportu „Tempo zespołu i prognoza”. Wspólny dla podglądu z przykładowymi danymi i raportu z API. */
const TeamVelocityView: React.FC<{ report: ReportVelocityDto }> = ({ report }) => {
    const { sprints } = report
    const hasSprints = sprints.length > 0
    const lastSprint = sprints[sprints.length - 1]
    // Prognoza startuje od końca ostatniego sprintu, więc po długiej przerwie może wypaść przed dniem raportu.
    const isForecastInPast =
        report.backlogRemainingHours > 0 &&
        report.forecastFinishDate !== null &&
        new Date(report.forecastFinishDate) < new Date(report.createdAt)

    return (
        <PreviewCard
            title={`Tempo zespołu i prognoza – ${report.project.name}`}
            subtitle={`Zakończone sprinty: ${sprints.length} • suma estymat (h) • wygenerowano ${formatDate(report.createdAt)}`}
        >
            <KpiRow>
                <Kpi
                    label="Średnie tempo na sprint"
                    value={hasSprints ? formatValue(report.averageVelocityHours, 'h') : '—'}
                    sub={
                        hasSprints
                            ? `min ${formatValue(report.minVelocityHours, 'h')} • max ${formatValue(report.maxVelocityHours, 'h')}`
                            : 'brak zakończonych sprintów'
                    }
                />
                <Kpi label="Pozostały backlog" value={formatValue(report.backlogRemainingHours, 'h')} sub={getBacklogNote(report)} />
                <Kpi
                    label="Planowany koniec"
                    value={report.expectedFinishDate ? formatDate(report.expectedFinishDate) : '—'}
                    sub={report.expectedFinishDate ? 'termin z projektu' : 'nie ustawiono w projekcie'}
                />
                <Kpi {...getForecast(report)} />
            </KpiRow>

            {isForecastInPast && lastSprint && (
                <p className="m-0 rounded-xl bg-yellow-50 px-4 py-3 text-[13px] text-slate-700">
                    Prognoza wypada w przeszłości, bo liczy się od końca ostatniego zakończonego sprintu (
                    {formatDate(lastSprint.endDate)}).
                </p>
            )}

            <AppBarChart
                title="Praca zaplanowana i zrobiona w ostatnich sprintach"
                data={sprints}
                xKey="name"
                series={series}
                unit="h"
                maxLabelLength={Math.floor(AXIS_LABEL_CHARACTERS / Math.max(sprints.length, 1))}
                emptyMessage="Projekt nie ma jeszcze zakończonych sprintów, więc nie da się policzyć tempa."
            />
        </PreviewCard>
    )
}

export default TeamVelocityView
