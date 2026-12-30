import React from 'react'
import { useProjectsAtRiskReport } from '../../../hooks/reports/useProjectsAtRiskReport'
import { ReportErrorCard, ReportLoadingCard, ReportMessageCard } from './ReportStateCards'
import ProjectsAtRiskView from './ProjectsAtRiskView'
import type { ReportProjectsAtRiskDto } from '../../../types/report'
import type { ReportContentProps } from './reportPreviewContext'
import ReportExportProvider from './ReportExportProvider'
import { projectsAtRiskCsv } from './reportCsv'

const HEADER = { title: 'Projekty zagrożone opóźnieniem', subtitle: 'Które projekty są zagrożone opóźnieniem?' }

/** Treść raportu z gotowych danych: świeżych albo zapisanych. Bez `reportId` nie ma czego zapisać. */
export const ProjectsAtRiskContent: React.FC<ReportContentProps<ReportProjectsAtRiskDto>> = ({ report, reportId }) => {
    if (report.projects.length === 0) {
        return <ReportMessageCard {...HEADER}>Nie ma żadnego aktywnego projektu.</ReportMessageCard>
    }

    return (
        <ReportExportProvider reportId={reportId} getSections={() => projectsAtRiskCsv(report)}>
            <ProjectsAtRiskView report={report} />
        </ReportExportProvider>
    )
}

/** Raport „Projekty zagrożone opóźnieniem” na danych z GET /api/reports/risks-report. Obejmuje wszystkie aktywne projekty. */
const ProjectsAtRiskReport: React.FC = () => {
    const { data: envelope, isLoading, isError, refetch } = useProjectsAtRiskReport()

    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError || !envelope) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />

    return <ProjectsAtRiskContent report={envelope.data} reportId={envelope.reportId} />
}

export default ProjectsAtRiskReport
