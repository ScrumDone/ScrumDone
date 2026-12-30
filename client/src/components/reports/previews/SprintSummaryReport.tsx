import React from 'react'
import { useSprintBurnupReport } from '../../../hooks/reports/useSprintBurnupReport'
import { ReportErrorCard, ReportLoadingCard, ReportMessageCard } from './ReportStateCards'
import SprintSummaryView from './SprintSummaryView'
import type { ReportSprintBurnupDto } from '../../../types/report'
import type { ReportContentProps } from './reportPreviewContext'
import ReportExportProvider from './ReportExportProvider'
import { sprintSummaryCsv } from './reportCsv'

const HEADER = { title: 'Podsumowanie sprintu', subtitle: 'Czy postępy zgadzają się z deklaracjami zespołu?' }

/** Treść raportu z gotowych danych: świeżych albo zapisanych. Bez `reportId` nie ma czego zapisać. */
export const SprintSummaryContent: React.FC<ReportContentProps<ReportSprintBurnupDto>> = ({ report, reportId }) => (
    <ReportExportProvider reportId={reportId} getSections={() => sprintSummaryCsv(report)}>
        <SprintSummaryView report={report} />
    </ReportExportProvider>
)

interface SprintSummaryReportProps {
    sprintId: string
}

/** Raport „Podsumowanie sprintu” na danych z GET /api/reports/burnup-report/{sprintId}. */
const SprintSummaryReport: React.FC<SprintSummaryReportProps> = ({ sprintId }) => {
    const { data: envelope, isLoading, isError, refetch } = useSprintBurnupReport(sprintId)

    if (!sprintId) {
        return <ReportMessageCard {...HEADER}>W linku brakuje sprintu. Wygeneruj raport ponownie.</ReportMessageCard>
    }
    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError || !envelope) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />

    return <SprintSummaryContent report={envelope.data} reportId={envelope.reportId} />
}

export default SprintSummaryReport
