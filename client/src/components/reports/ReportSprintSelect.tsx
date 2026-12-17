import React from 'react'
import type { useReportSprint } from '../../hooks/reports/useReportSprint'

interface ReportSprintSelectProps {
    id: string
    selection: ReturnType<typeof useReportSprint>
    className: string
}

const formatShortDate = (date: string | null) =>
    date ? new Date(date).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' }) : '?'

/** Lista trwających i zaplanowanych sprintów wybranego projektu. */
const ReportSprintSelect: React.FC<ReportSprintSelectProps> = ({ id, selection, className }) => {
    const { sprints, sprintId, setSprintId, isLoading, isError } = selection
    const placeholder = isLoading
        ? 'Ładowanie sprintów...'
        : isError
          ? 'Nie udało się wczytać sprintów'
          : 'Brak trwających i zaplanowanych sprintów'

    return (
        <select
            id={id}
            value={sprintId}
            disabled={sprints.length === 0}
            onChange={(event) => setSprintId(event.target.value)}
            className={className}
        >
            {sprints.length === 0 && <option value="">{placeholder}</option>}
            {sprints.map((sprint) => (
                <option key={sprint.id} value={sprint.id}>
                    {formatShortDate(sprint.startDate)}–{formatShortDate(sprint.endDate)}
                    {sprint.isPlanned ? '' : ' (trwa)'} • {sprint.name || 'bez nazwy'}
                </option>
            ))}
        </select>
    )
}

export default ReportSprintSelect
