import React from 'react'
import { useProjects } from '../../../hooks/projects/useProjects'
import { REPORT_PROJECTS_QUERY } from '../../../hooks/reports/useReportProject'
import { useWorkloadReport } from '../../../hooks/reports/useWorkloadReport'
import { PreviewCard } from './ReportPreviewParts'
import TeamWorkloadView from './TeamWorkloadView'

interface TeamWorkloadReportProps {
    /** Pusta lista = wszystkie projekty. */
    projectIds: string[]
}

/** Raport „Obciążenie zespołu” na danych z GET /api/reports/workload/{projectId}, połączonych z wybranych projektów. */
const TeamWorkloadReport: React.FC<TeamWorkloadReportProps> = ({ projectIds }) => {
    // Lista projektów daje id dla „wszystkich” i kolory, których raport nie zawiera.
    const projectsQuery = useProjects(REPORT_PROJECTS_QUERY)
    const projects = projectsQuery.data?.items ?? []
    const isAllProjects = projectIds.length === 0
    const reportQuery = useWorkloadReport(isAllProjects ? projects.map((project) => project.id) : projectIds)
    const report = reportQuery.data

    if (reportQuery.isLoading || (isAllProjects && projectsQuery.isLoading)) {
        return (
            <MessageCard>
                <p role="status" className="animate-pulse">Ładowanie raportu...</p>
            </MessageCard>
        )
    }

    if (reportQuery.isError || (isAllProjects && projectsQuery.isError)) {
        return (
            <MessageCard>
                <p role="alert" className="text-red-700">Nie udało się wczytać raportu.</p>
                <button
                    type="button"
                    onClick={() => {
                        if (projectsQuery.isError) void projectsQuery.refetch()
                        reportQuery.refetch()
                    }}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                >
                    Spróbuj ponownie
                </button>
            </MessageCard>
        )
    }

    if (!report) {
        return <MessageCard>Nie ma jeszcze żadnego projektu.</MessageCard>
    }

    if (report.usersWorkloads.length === 0) {
        return <MessageCard>W wybranych projektach nie ma jeszcze członków zespołu.</MessageCard>
    }

    const scope = isAllProjects
        ? 'wszystkie projekty'
        : report.projectNames.length === 1
          ? `zespół projektu ${report.projectNames[0]}`
          : `zespoły ${report.projectNames.length} projektów`

    return (
        <TeamWorkloadView
            report={report}
            subtitle={`Zadania z trwających sprintów • suma estymat (h) • ${scope}`}
            projectColors={new Map(projects.map((project) => [project.id, project.hexColor]))}
        />
    )
}

const MessageCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <PreviewCard title="Obciążenie zespołu" subtitle="Kto ile ma pracy?">
        <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-sm text-slate-500">{children}</div>
    </PreviewCard>
)

export default TeamWorkloadReport
