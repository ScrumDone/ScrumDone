import React from 'react'
import { useWorkloadReport } from '../../../hooks/reports/useWorkloadReport'
import { ReportErrorCard, ReportLoadingCard, ReportMessageCard } from './ReportStateCards'
import TeamWorkloadView from './TeamWorkloadView'
import ReportExportProvider from './ReportExportProvider'
import { teamWorkloadCsv } from './reportCsv'

const HEADER = { title: 'Obciążenie zespołu', subtitle: 'Kto ile ma pracy?' }

interface TeamWorkloadReportProps {
    /** Pusta lista = wszystkie osoby. */
    userIds: string[]
}

/** Raport „Obciążenie zespołu” na danych z GET /api/reports/workload/{projectId}, połączonych ze wszystkich projektów. */
const TeamWorkloadReport: React.FC<TeamWorkloadReportProps> = ({ userIds }) => {
    const { data: report, projects, isLoading, isError, refetch } = useWorkloadReport()

    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError) return <ReportErrorCard {...HEADER} onRetry={refetch} />

    if (!report) {
        return <ReportMessageCard {...HEADER}>Nie ma jeszcze żadnego projektu.</ReportMessageCard>
    }

    if (report.usersWorkloads.length === 0) {
        return <ReportMessageCard {...HEADER}>W projektach nie ma jeszcze członków zespołu.</ReportMessageCard>
    }

    const usersWorkloads =
        userIds.length === 0
            ? report.usersWorkloads
            : report.usersWorkloads.filter((person) => userIds.includes(person.userSummary.id))

    if (usersWorkloads.length === 0) {
        return <ReportMessageCard {...HEADER}>Wybranych osób nie ma już w żadnym projekcie.</ReportMessageCard>
    }

    const filteredReport = { ...report, usersWorkloads }

    return (
        <ReportExportProvider getSections={() => teamWorkloadCsv(filteredReport)}>
            <TeamWorkloadView
                report={filteredReport}
                subtitle="Zadania z trwających sprintów • suma estymat (h) • wszystkie projekty"
                projectColors={new Map(projects.map((project) => [project.id, project.hexColor]))}
            />
        </ReportExportProvider>
    )
}

export default TeamWorkloadReport
