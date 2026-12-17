import React from 'react'
import type { PastSprintSummary, ReportSprintsDto } from '../../../types/report'
import AppBarChart from '../../charts/AppBarChart'
import { formatValue, type ChartSeries } from '../../charts/chartTheme'
import { Kpi, KpiRow, PreviewCard, SectionTitle } from './ReportPreviewParts'
import SprintCapacityBar from './SprintCapacityBar'
import { formatCount, formatDate, getMaxLabelLength } from './reportFormat'

const series: ChartSeries<PastSprintSummary>[] = [{ dataKey: 'totalHours', label: 'zaplanowane' }]

/** Status liczy backend, tutaj dobieramy tylko tekst i kolor. */
function getStatus(report: ReportSprintsDto): React.ComponentProps<typeof Kpi> {
    const label = 'Status'
    switch (report.status) {
        case 'Overloaded':
            return {
                label,
                value: 'Przeładowany',
                sub: `${formatValue(report.overloadHours, 'h')} ponad zalecany zakres`,
                tone: 'red',
                subTone: 'red',
            }
        case 'Underloaded':
            return {
                label,
                value: 'Za mało pracy',
                sub: `${formatValue(report.recommendedMinHours - report.plannedHours, 'h')} poniżej zalecanego zakresu`,
                tone: 'amber',
            }
        case 'OK':
            return { label, value: 'W normie', sub: 'mieści się w zalecanym zakresie', tone: 'green', subTone: 'green' }
        case 'No Historical Data':
            return { label, value: 'Brak danych', sub: 'brak historii do porównania' }
    }
}

/** Wygląd raportu „Planowanie sprintu”. Wspólny dla podglądu z przykładowymi danymi i raportu z API. */
const SprintPlanningView: React.FC<{ report: ReportSprintsDto }> = ({ report }) => {
    // API podaje sprinty od najnowszego, a na wykresie czas ma płynąć w prawo.
    const pastSprints = [...report.pastSprints].reverse()
    const hasHistory = pastSprints.length > 0
    const rangeNote = pastSprints.length === 1 ? 'jak w poprzednim sprincie' : 'najmniej i najwięcej na sprint'
    const { recommendedMinHours: minHours, recommendedMaxHours: maxHours } = report
    const range = minHours === maxHours ? formatValue(minHours, 'h') : `${formatValue(minHours)}–${formatValue(maxHours, 'h')}`

    return (
        <PreviewCard
            title={`Planowanie sprintu – ${report.sprint.name || 'sprint bez nazwy'}`}
            subtitle={`${report.project.name} • suma estymat (h), także zadań nieukończonych • wygenerowano ${formatDate(report.createdAt)}`}
        >
            <KpiRow>
                <Kpi
                    label="Zalecany zakres"
                    value={hasHistory ? range : '—'}
                    sub={hasHistory ? rangeNote : 'brak poprzednich sprintów'}
                />
                <Kpi
                    label="Średnio na sprint"
                    value={hasHistory ? formatValue(report.averageSprintHours, 'h') : '—'}
                    sub={
                        hasHistory
                            ? `z ${formatCount(pastSprints.length, 'poprzedniego sprintu', 'poprzednich sprintów', 'poprzednich sprintów')}`
                            : 'brak poprzednich sprintów'
                    }
                />
                <Kpi
                    label="Zaplanowano"
                    value={formatValue(report.plannedHours, 'h')}
                    sub={formatCount(report.plannedCount, 'zadanie', 'zadania', 'zadań')}
                />
                <Kpi {...getStatus(report)} />
            </KpiRow>

            {hasHistory && (
                <div>
                    <SectionTitle>Zaplanowana praca na tle zalecanego zakresu</SectionTitle>
                    <SprintCapacityBar
                        minHours={minHours}
                        maxHours={maxHours}
                        averageHours={report.averageSprintHours}
                        plannedHours={report.plannedHours}
                        isOverloaded={report.status === 'Overloaded'}
                    />
                </div>
            )}

            <AppBarChart
                title="Zaplanowane godziny w poprzednich sprintach"
                data={pastSprints}
                xKey="name"
                series={series}
                unit="h"
                maxLabelLength={getMaxLabelLength(pastSprints.length)}
                emptyMessage="Przed tym sprintem nie było innych, więc nie ma z czym porównać."
            />
        </PreviewCard>
    )
}

export default SprintPlanningView
