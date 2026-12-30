import React from 'react'
import { useCompletedReport, type CompletedReportFilters } from '../../../hooks/reports/useCompletedReport'
import type { ReportCompletedDto } from '../../../types/report'
import { ReportErrorCard, ReportLoadingCard } from './ReportStateCards'
import CompletedWorkView from './CompletedWorkView'
import type { ReportContentProps } from './reportPreviewContext'
import ReportExportProvider from './ReportExportProvider'
import { completedWorkCsv } from './reportCsv'

const HEADER = { title: 'Co zostało zrobione', subtitle: 'Co zostało zrobione w danym okresie?' }

/** Treść raportu z gotowych danych: świeżych albo zapisanych. Bez `reportId` nie ma czego zapisać. */
export const CompletedWorkContent: React.FC<ReportContentProps<ReportCompletedDto>> = ({ report, reportId }) => (
    <ReportExportProvider reportId={reportId} getSections={() => completedWorkCsv(report)}>
        <CompletedWorkView report={report} />
    </ReportExportProvider>
)

/** Raport „Co zostało zrobione” na danych z GET /api/reports/completed-report. */
const CompletedWorkReport: React.FC<CompletedReportFilters> = (filters) => {
    const { data: envelope, isLoading, isError, refetch } = useCompletedReport(filters)

    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError || !envelope) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />

    return <CompletedWorkContent report={envelope.data} reportId={envelope.reportId} />
}

export default CompletedWorkReport
