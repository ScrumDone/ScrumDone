import React from 'react'
import { useVelocityReport } from '../../../hooks/reports/useVelocityReport'
import { ReportErrorCard, ReportLoadingCard, ReportMessageCard } from './ReportStateCards'
import TeamVelocityView from './TeamVelocityView'
import type { ReportVelocityDto } from '../../../types/report'
import type { ReportContentProps } from './reportPreviewContext'
import ReportExportProvider from './ReportExportProvider'
import { teamVelocityCsv } from './reportCsv'

const HEADER = { title: 'Tempo zespołu i prognoza', subtitle: 'Jak szybko pracujemy i kiedy skończymy?' }

/** Treść raportu z gotowych danych: świeżych albo zapisanych. Bez `reportId` nie ma czego zapisać. */
export const TeamVelocityContent: React.FC<ReportContentProps<ReportVelocityDto>> = ({ report, reportId }) => (
    <ReportExportProvider reportId={reportId} getSections={() => teamVelocityCsv(report)}>
        <TeamVelocityView report={report} />
    </ReportExportProvider>
)

interface TeamVelocityReportProps {
    projectId: string
    /** Ile ostatnich zakończonych sprintów wziąć pod uwagę. */
    sprintCount: number
}

/** Raport „Tempo zespołu i prognoza” na danych z GET /api/reports/sprints-velocity/{projectId}. */
const TeamVelocityReport: React.FC<TeamVelocityReportProps> = ({ projectId, sprintCount }) => {
    const { data: envelope, isLoading, isError, refetch } = useVelocityReport(projectId, sprintCount)

    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />
    if (!envelope) {
        return <ReportMessageCard {...HEADER}>W linku brakuje projektu. Wygeneruj raport ponownie.</ReportMessageCard>
    }

    return <TeamVelocityContent report={envelope.data} reportId={envelope.reportId} />
}

export default TeamVelocityReport
