import React from 'react'
import { useSprintBurnupReport } from '../../../hooks/reports/useSprintBurnupReport'
import { ReportErrorCard, ReportLoadingCard, ReportMessageCard } from './ReportStateCards'
import SprintSummaryView from './SprintSummaryView'
import ReportExportProvider from './ReportExportProvider'
import { sprintSummaryCsv } from './reportCsv'

const HEADER = { title: 'Podsumowanie sprintu', subtitle: 'Czy postępy zgadzają się z deklaracjami zespołu?' }

interface SprintSummaryReportProps {
    sprintId: string
}

/** Raport „Podsumowanie sprintu” na danych z GET /api/reports/burnup-report/{sprintId}. */
const SprintSummaryReport: React.FC<SprintSummaryReportProps> = ({ sprintId }) => {
    const { data: report, isLoading, isError, refetch } = useSprintBurnupReport(sprintId)

    if (!sprintId) {
        return <ReportMessageCard {...HEADER}>W linku brakuje sprintu. Wygeneruj raport ponownie.</ReportMessageCard>
    }
    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError || !report) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />

    return (
        <ReportExportProvider getSections={() => sprintSummaryCsv(report)}>
            <SprintSummaryView report={report} />
        </ReportExportProvider>
    )
}

export default SprintSummaryReport
