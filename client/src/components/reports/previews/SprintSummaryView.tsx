import React, { useState } from 'react'
import { ReferenceDot } from 'recharts'
import type { ReportSprintBurnupDto, StatusBreakdown, UnfinishedAssignment } from '../../../types/report'
import AppLineChart, { type LineChartSeries } from '../../charts/AppLineChart'
import { formatValue } from '../../charts/chartTheme'
import { Kpi, KpiRow, PreviewCard, SectionTitle } from './ReportPreviewParts'

/** Tyle niedokończonych zadań widać od razu. Resztę rozwija „Pokaż wszystkie”. */
const UNFINISHED_LIMIT = 5

/** Kolejność statusów na pasku, jak na tablicy: najpierw zrobione. Nieznane statusy idą na koniec. */
const STATUS_ORDER = ['Done', 'In Progress', 'In Review', 'Blocked', 'To Do']

const SCOPE_COLOR = 'var(--color-scrumdone-orange)'
const DONE_COLOR = 'var(--color-scrumdone-blue-main)'

type BurnupRow = {
    label: string
    scopeHours: number
    /** Null dla dni po dacie wygenerowania raportu, żeby linia „wykonano” urwała się na dziś. */
    doneHours: number | null
}

const series: LineChartSeries<BurnupRow>[] = [
    { dataKey: 'scopeHours', label: 'zakres', color: SCOPE_COLOR, curve: 'stepAfter' },
    { dataKey: 'doneHours', label: 'wykonano', color: DONE_COLOR },
]

const dayLabel = (day: number) => `dz. ${day}`

const formatDayMonth = (date: string) => new Date(date).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' })
const formatFullDate = (date: string) =>
    new Date(date).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric' })

const statusRank = (status: StatusBreakdown) => {
    const index = STATUS_ORDER.indexOf(status.name)
    return index === -1 ? STATUS_ORDER.length : index
}

/** Jasne kolory statusów (np. To Do #D1D5DB) są nieczytelne jako tekst na białym tle. */
const READABLE_FALLBACK_COLOR = 'var(--color-slate-500)'

/** Kolor tekstu statusu: kolor z bazy, a gdy jest za jasny – szary, który da się przeczytać. */
const statusTextColor = (hexColor: string) => {
    const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hexColor)
    if (!match) return READABLE_FALLBACK_COLOR
    const [r, g, b] = match.slice(1).map((part) => parseInt(part, 16) / 255) as [number, number, number]
    // Jasność postrzegana (wagi z Rec. 709): powyżej 0,75 tekst ginie na białym tle (To Do ma 0,83, żółty In Review 0,70).
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
    return luminance > 0.75 ? READABLE_FALLBACK_COLOR : hexColor
}

/** Początek dnia w lokalnej strefie, żeby porównywać same daty. */
const startOfDay = (date: string) => {
    const day = new Date(date)
    day.setHours(0, 0, 0, 0)
    return day.getTime()
}

interface SprintSummaryViewProps {
    report: ReportSprintBurnupDto
}

/** Wygląd raportu „Podsumowanie sprintu”. Wspólny dla podglądu z przykładowymi danymi i raportu z API. */
const SprintSummaryView: React.FC<SprintSummaryViewProps> = ({ report }) => {
    const statuses = report.statusBreakdown.filter((status) => status.count > 0).sort((a, b) => statusRank(a) - statusRank(b))
    const totalCount = statuses.reduce((sum, status) => sum + status.count, 0)

    // Backend zwraca punkty także dla przyszłych dni sprintu, z powtórzoną wartością „wykonano”.
    // Płaska linia w przyszłość wyglądałaby jak zastój, więc urywamy ją na dniu wygenerowania raportu.
    const generatedDay = startOfDay(report.generatedAt)
    const burnup: BurnupRow[] = report.burnup.map((point) => ({
        label: dayLabel(point.day),
        scopeHours: point.scopeHours,
        doneHours: startOfDay(point.date) <= generatedDay ? point.doneHours : null,
    }))

    const sprintName = report.sprint.name || 'sprint bez nazwy'

    return (
        <PreviewCard
            title={`Podsumowanie sprintu – ${sprintName}`}
            subtitle={`${report.project.name} • ${formatDayMonth(report.sprint.startDate)} – ${formatFullDate(report.sprint.endDate)} • wygenerowano ${formatFullDate(report.generatedAt)}`}
        >
            <KpiRow>
                <Kpi label="Zaplanowano" value={`${report.planned.count} zad. • ${formatValue(report.planned.hours, 'h')}`} />
                <Kpi label="Zrobiono" value={`${report.done.count} zad. • ${formatValue(report.done.hours, 'h')}`} />
                <Kpi label="Realizacja planu" value={`${report.completionPct}%`} />
                <Kpi label="Po terminie" value={report.overdueCount} {...(report.overdueCount > 0 && { valueTone: 'red' as const })} />
            </KpiRow>

            {totalCount > 0 ? (
                <div>
                    <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                        {statuses.map((status) => (
                            <div
                                key={status.statusId}
                                title={`${status.name}: ${status.count}`}
                                style={{ width: `${(status.count / totalCount) * 100}%`, backgroundColor: status.hexColor }}
                            />
                        ))}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-3.5 text-[12px] text-slate-600">
                        {statuses.map((status) => (
                            <span key={status.statusId} className="flex items-center gap-1">
                                <span aria-hidden="true" className="inline-block h-[9px] w-[9px] rounded-full" style={{ backgroundColor: status.hexColor }} />
                                {status.name} {status.count}
                            </span>
                        ))}
                    </div>
                </div>
            ) : (
                <p className="m-0 text-[13px] text-slate-500">W sprincie nie ma jeszcze zadań.</p>
            )}

            <div className="grid grid-cols-2 gap-[22px]">
                <AppLineChart
                    title="Burnup"
                    data={burnup}
                    xKey="label"
                    series={series}
                    unit="h"
                    height={240}
                    showDots={burnup.length <= 14}
                >
                    {report.scopeChanges.map((change) => {
                        const point = report.burnup.find((p) => p.day === change.day)
                        if (!point) return null
                        const sign = change.deltaHours > 0 ? '+' : '−'
                        return (
                            <ReferenceDot
                                key={change.day}
                                x={dayLabel(change.day)}
                                y={point.scopeHours}
                                r={3}
                                fill={SCOPE_COLOR}
                                stroke="none"
                                label={{
                                    value: `zakres ${sign}${formatValue(Math.abs(change.deltaHours), 'h')} (dz. ${change.day})`,
                                    position: 'top',
                                    fill: SCOPE_COLOR,
                                    fontSize: 11,
                                }}
                            />
                        )
                    })}
                </AppLineChart>

                <UnfinishedList items={report.unfinished} total={report.unfinishedTotal} />
            </div>
        </PreviewCard>
    )
}

const UnfinishedList: React.FC<{ items: UnfinishedAssignment[]; total: number }> = ({ items, total }) => {
    const [showAll, setShowAll] = useState(false)

    return (
        <div>
            <SectionTitle>Niedokończone ({total})</SectionTitle>
            {items.length === 0 ? (
                <p className="m-0 text-[13px] text-slate-500">Wszystkie zadania sprintu są zrobione.</p>
            ) : (
                <ul className="m-0 list-none p-0">
                    {items.map((item, index) => (
                        // Zadania ponad limit są tylko ukryte na ekranie – w druku widać całą listę.
                        <li
                            key={item.id}
                            className={`${!showAll && index >= UNFINISHED_LIMIT ? 'hidden print:flex' : 'flex'} justify-between gap-3 border-b border-slate-100 py-1.5 text-[12.5px]`}
                        >
                            <span className="min-w-0 wrap-break-word">{item.name}</span>
                            {item.isOverdue ? (
                                <span className="shrink-0 text-scrumdone-red-600">
                                    po terminie{item.priority ? ` • ${item.priority.name}` : ''}
                                </span>
                            ) : (
                                <span className="shrink-0" style={{ color: statusTextColor(item.status.hexColor) }}>
                                    {item.status.name}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {items.length > UNFINISHED_LIMIT && (
                <button
                    type="button"
                    onClick={() => setShowAll((value) => !value)}
                    className="mt-1.5 cursor-pointer text-[12.5px] text-scrumdone-blue-600 underline print:hidden"
                >
                    {showAll ? 'Pokaż mniej' : `Pokaż wszystkie (${items.length})`}
                </button>
            )}
        </div>
    )
}

export default SprintSummaryView
