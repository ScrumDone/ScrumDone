import React from 'react'
import type { useReportProject } from '../../hooks/reports/useReportProject'

interface ReportProjectSelectProps {
    id: string
    selection: ReturnType<typeof useReportProject>
    className: string
}

/** Lista prawdziwych projektów z API (dla raportów z żywymi danymi). */
const ReportProjectSelect: React.FC<ReportProjectSelectProps> = ({ id, selection, className }) => {
    const { projects, projectId, setProjectId, isLoading, isError } = selection
    const placeholder = isLoading
        ? 'Ładowanie projektów...'
        : isError
          ? 'Nie udało się wczytać projektów'
          : 'Brak projektów'

    return (
        <select
            id={id}
            value={projectId}
            disabled={projects.length === 0}
            onChange={(event) => setProjectId(event.target.value)}
            className={className}
        >
            {projects.length === 0 && <option value="">{placeholder}</option>}
            {projects.map((project) => (
                <option key={project.id} value={project.id}>
                    {project.name}
                </option>
            ))}
        </select>
    )
}

export default ReportProjectSelect
