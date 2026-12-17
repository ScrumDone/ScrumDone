import React from 'react'
import { useWorkloadReport } from '../../../hooks/reports/useWorkloadReport'
import { PreviewCard } from './ReportPreviewParts'
import TeamWorkloadView from './TeamWorkloadView'

interface TeamWorkloadReportProps {
    /** Pusta lista = wszystkie osoby. */
    userIds: string[]
}

/** Raport „Obciążenie zespołu” na danych z GET /api/reports/workload/{projectId}, połączonych ze wszystkich projektów. */
const TeamWorkloadReport: React.FC<TeamWorkloadReportProps> = ({ userIds }) => {
    const { data: report, projects, isLoading, isError, refetch } = useWorkloadReport()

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
                    onClick={refetch}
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
        return <MessageCard>W projektach nie ma jeszcze członków zespołu.</MessageCard>
    }

    const usersWorkloads =
        userIds.length === 0
            ? report.usersWorkloads
            : report.usersWorkloads.filter((person) => userIds.includes(person.userSummary.id))

    if (usersWorkloads.length === 0) {
        return <MessageCard>Wybranych osób nie ma już w żadnym projekcie.</MessageCard>
    }

    return (
        <TeamWorkloadView
            report={{ ...report, usersWorkloads }}
            subtitle="Zadania z trwających sprintów • suma estymat (h) • wszystkie projekty"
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
