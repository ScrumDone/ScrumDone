import React from 'react'
import { useCompletedReport, type CompletedReportFilters } from '../../../hooks/reports/useCompletedReport'
import { useUsers } from '../../../hooks/users/useUsers'
import { ReportErrorCard, ReportLoadingCard } from './ReportStateCards'
import CompletedWorkView from './CompletedWorkView'

const HEADER = { title: 'Co zostało zrobione', subtitle: 'Co zostało zrobione w danym okresie?' }

/** Raport „Co zostało zrobione” na danych z GET /api/reports/completed-report. Osoba filtrowana na froncie. */
const CompletedWorkReport: React.FC<CompletedReportFilters> = (filters) => {
    const { data: report, isLoading, isError, refetch } = useCompletedReport(filters)
    // Ta sama lista co w popupie, więc zwykle jest już w pamięci podręcznej.
    const users = useUsers(1, 100)
    const personName = filters.userId ? users.data?.items.find((user) => user.id === filters.userId)?.name : undefined

    if (isLoading) return <ReportLoadingCard {...HEADER} />
    if (isError || !report) return <ReportErrorCard {...HEADER} onRetry={() => void refetch()} />

    return <CompletedWorkView report={report} personName={personName} />
}

export default CompletedWorkReport
