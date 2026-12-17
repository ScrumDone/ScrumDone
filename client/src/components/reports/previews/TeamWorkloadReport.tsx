import React from 'react'
import { useProjects } from '../../../hooks/projects/useProjects'
import { REPORT_PROJECTS_QUERY } from '../../../hooks/reports/useReportProject'
import { useWorkloadReport } from '../../../hooks/reports/useWorkloadReport'
import { PreviewCard } from './ReportPreviewParts'
import TeamWorkloadView from './TeamWorkloadView'

interface TeamWorkloadReportProps {
    projectId: string
}

/** Raport „Obciążenie zespołu” na danych z GET /api/reports/workload/{projectId}. */
const TeamWorkloadReport: React.FC<TeamWorkloadReportProps> = ({ projectId }) => {
    const { data: report, isLoading, isError, refetch } = useWorkloadReport(projectId)
    // Raport nie zawiera kolorów projektów, więc bierzemy je z listy projektów.
    const { data: projects } = useProjects(REPORT_PROJECTS_QUERY)

    if (isLoading) {
        return (
            <MessageCard>
                <p role="status" className="animate-pulse">Ładowanie raportu...</p>
            </MessageCard>
        )
    }

    if (isError) {
        return (
            <MessageCard>
                <p role="alert" className="text-red-700">Nie udało się wczytać raportu.</p>
                <button
                    type="button"
                    onClick={() => void refetch()}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                >
                    Spróbuj ponownie
                </button>
            </MessageCard>
        )
    }

    if (!report) {
        return <MessageCard>W linku brakuje projektu. Wygeneruj raport ponownie.</MessageCard>
    }

    if (report.usersWorkloads.length === 0) {
        return <MessageCard>Projekt „{report.projectName}” nie ma jeszcze członków zespołu.</MessageCard>
    }

    return (
        <TeamWorkloadView
            report={report}
            subtitle={`Zadania z trwających sprintów • suma estymat (h) • zespół projektu ${report.projectName}`}
            projectColors={new Map(projects?.items.map((project) => [project.id, project.hexColor]))}
        />
    )
}

const MessageCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <PreviewCard title="Obciążenie zespołu" subtitle="Kto ile ma pracy?">
        <div className="flex min-h-60 flex-col items-center justify-center gap-3 text-sm text-slate-500">{children}</div>
    </PreviewCard>
)

export default TeamWorkloadReport
