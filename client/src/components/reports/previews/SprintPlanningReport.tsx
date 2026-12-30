import React from 'react'
import { useSprintPlanningReport } from '../../../hooks/reports/useSprintPlanningReport'
import { ReportErrorCard, ReportLoadingCard, ReportMessageCard } from './ReportStateCards'
import SprintPlanningView from './SprintPlanningView'
import type { ReportSprintsDto } from '../../../types/report'
import type { ReportContentProps } from './reportPreviewContext'
import ReportExportProvider from './ReportExportProvider'
import { sprintPlanningCsv } from './reportCsv'

const HEADER = { title: 'Planowanie sprintu', subtitle: 'Ile pracy realnie wziąć do następnego sprintu?' }

/** Treść raportu z gotowych danych: świeżych albo zapisanych. Bez `reportId` nie ma czego zapisać. */
export const SprintPlanningContent: React.FC<ReportContentProps<ReportSprintsDto>> = ({ report, reportId }) => (
    <ReportExportProvider reportId={reportId} getSections={() => sprintPlanningCsv(report)}>
        <SprintPlanningView report={report} />
    </ReportExportProvider>
)

interface SprintPlanningReportProps {
    sprintId: string
    /** Z ilu poprzednich sprintów policzyć zalecany zakres. */
    sprintCount: number
}

/** Raport „Planowanie sprintu” na danych z GET /api/reports/sprints/{id}. Endpoint przyjmuje id sprintu, nie projektu. */
const SprintPlanningReport: React.FC<SprintPlanningReportProps> = ({ sprintId, sprintCount }) => {
    const { data: envelope, isLoading, isError, refetch } = useSprintPlanningReport(sprintId, sprintCount)

    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />
    if (!envelope) {
        return <ReportMessageCard {...HEADER}>W linku brakuje sprintu. Wygeneruj raport ponownie.</ReportMessageCard>
    }

    return <SprintPlanningContent report={envelope.data} reportId={envelope.reportId} />
}

export default SprintPlanningReport
