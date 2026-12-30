import React from 'react'
import { useProjectsAtRiskReport } from '../../../hooks/reports/useProjectsAtRiskReport'
import { ReportErrorCard, ReportLoadingCard, ReportMessageCard } from './ReportStateCards'
import ProjectsAtRiskView from './ProjectsAtRiskView'
import ReportExportProvider from './ReportExportProvider'
import { projectsAtRiskCsv } from './reportCsv'

const HEADER = { title: 'Projekty zagrożone opóźnieniem', subtitle: 'Które projekty są zagrożone opóźnieniem?' }

/** Raport „Projekty zagrożone opóźnieniem” na danych z GET /api/reports/risks-report. Obejmuje wszystkie aktywne projekty. */
const ProjectsAtRiskReport: React.FC = () => {
    const { data: report, isLoading, isError, refetch } = useProjectsAtRiskReport()

    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError || !report) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />

    if (report.projects.length === 0) {
        return <ReportMessageCard {...HEADER}>Nie ma żadnego aktywnego projektu.</ReportMessageCard>
    }

    return (
        <ReportExportProvider getSections={() => projectsAtRiskCsv(report)}>
            <ProjectsAtRiskView report={report} />
        </ReportExportProvider>
    )
}

export default ProjectsAtRiskReport
