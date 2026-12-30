import React from 'react'
import { useProjects } from '../../../hooks/projects/useProjects'
import { REPORT_PROJECTS_QUERY } from '../../../hooks/reports/useReportProject'
import { useWorkloadReport } from '../../../hooks/reports/useWorkloadReport'
import type { ReportWorkloadDto } from '../../../types/report'
import { ReportErrorCard, ReportLoadingCard, ReportMessageCard } from './ReportStateCards'
import TeamWorkloadView from './TeamWorkloadView'
import type { ReportContentProps } from './reportPreviewContext'
import ReportExportProvider from './ReportExportProvider'
import { teamWorkloadCsv } from './reportCsv'

const HEADER = { title: 'Obciążenie zespołu', subtitle: 'Kto ile ma pracy?' }

/** Treść raportu z gotowych danych: świeżych albo zapisanych. Bez `reportId` nie ma czego zapisać. */
export const TeamWorkloadContent: React.FC<ReportContentProps<ReportWorkloadDto>> = ({ report, reportId }) => {
    // Raport nie zawiera kolorów projektów, więc zapisany też pokazuje aktualne. Bez listy projektów paski są szare.
    const projects = useProjects(REPORT_PROJECTS_QUERY).data?.items ?? []

    if (report.usersWorkloads.length === 0) {
        return <ReportMessageCard {...HEADER}>Żadna z wybranych osób nie należy do projektu.</ReportMessageCard>
    }

    return (
        <ReportExportProvider reportId={reportId} getSections={() => teamWorkloadCsv(report)}>
            <TeamWorkloadView
                report={report}
                subtitle="Zadania z trwających sprintów • suma estymat (h) • wszystkie projekty"
                projectColors={new Map(projects.map((project) => [project.id, project.hexColor]))}
            />
        </ReportExportProvider>
    )
}

interface TeamWorkloadReportProps {
    /** Pusta lista = wszystkie osoby. */
    userIds: string[]
}

/** Raport „Obciążenie zespołu” na danych z GET /api/reports/workload (wszystkie projekty). */
const TeamWorkloadReport: React.FC<TeamWorkloadReportProps> = ({ userIds }) => {
    const { data: envelope, isLoading, isError, refetch } = useWorkloadReport(userIds)

    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError || !envelope) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />

    return <TeamWorkloadContent report={envelope.data} reportId={envelope.reportId} />
}

export default TeamWorkloadReport
