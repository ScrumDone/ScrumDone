import React from 'react'
import { isPeriodValid, type CompletedReportFilters } from '../../hooks/reports/useCompletedReport'
import { REPORT_PROJECTS_QUERY } from '../../hooks/reports/useReportProject'
import { useCompanies } from '../../hooks/companies/useCompanies'
import { useProjects } from '../../hooks/projects/useProjects'
import { useUsers } from '../../hooks/users/useUsers'

interface ReportCompletedFiltersProps {
    value: CompletedReportFilters
    onChange: (value: CompletedReportFilters) => void
    labelClassName: string
    fieldClassName: string
    selectClassName: string
}

/** Filtry raportu „Co zostało zrobione”: okres, firma, projekt i osoba. */
const ReportCompletedFilters: React.FC<ReportCompletedFiltersProps> = ({
    value,
    onChange,
    labelClassName,
    fieldClassName,
    selectClassName,
}) => {
    const companies = useCompanies(1, 100)
    const projects = useProjects(REPORT_PROJECTS_QUERY)
    const users = useUsers(1, 100)

    const allProjects = projects.data?.items ?? []
    // Po wybraniu firmy zostają tylko jej projekty.
    const visibleProjects = value.companyId ? allProjects.filter((p) => p.companyId === value.companyId) : allProjects
    const sortedUsers = [...(users.data?.items ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'pl'))

    const set = (patch: Partial<CompletedReportFilters>) => onChange({ ...value, ...patch })

    const changeCompany = (companyId: string) => {
        const project = allProjects.find((p) => p.id === value.projectId)
        // Projekt innej firmy dałby pusty raport, więc wybór projektu wraca do „wszystkich”.
        const keepProject = !companyId || project?.companyId === companyId
        set({ companyId, projectId: keepProject ? value.projectId : '' })
    }

    return (
        <>
            <div>
                <span className={labelClassName}>Okres</span>
                <div className="grid grid-cols-2 gap-2">
                    <input
                        type="date"
                        aria-label="Od"
                        value={value.from}
                        max={value.to || undefined}
                        onChange={(event) => set({ from: event.target.value })}
                        className={fieldClassName}
                    />
                    <input
                        type="date"
                        aria-label="Do"
                        value={value.to}
                        min={value.from || undefined}
                        onChange={(event) => set({ to: event.target.value })}
                        className={fieldClassName}
                    />
                </div>
                {!isPeriodValid(value) && (
                    <p className="mt-1.5 font-segoe-ui text-xs leading-4 text-red-700">Data „od” jest po dacie „do”.</p>
                )}
            </div>

            <div>
                <label className={labelClassName} htmlFor="report-company">
                    Firma
                </label>
                <select
                    id="report-company"
                    value={value.companyId}
                    onChange={(event) => changeCompany(event.target.value)}
                    className={selectClassName}
                >
                    <option value="">{companies.isLoading ? 'Ładowanie firm...' : 'Wszystkie firmy'}</option>
                    {(companies.data?.items ?? []).map((company) => (
                        <option key={company.id} value={company.id}>
                            {company.name}
                        </option>
                    ))}
                </select>
            </div>

            <div>
                <label className={labelClassName} htmlFor="report-project">
                    Projekt
                </label>
                <select
                    id="report-project"
                    value={value.projectId}
                    onChange={(event) => set({ projectId: event.target.value })}
                    className={selectClassName}
                >
                    <option value="">{projects.isLoading ? 'Ładowanie projektów...' : 'Wszystkie projekty'}</option>
                    {visibleProjects.map((project) => (
                        <option key={project.id} value={project.id}>
                            {project.name}
                        </option>
                    ))}
                </select>
            </div>

            <div>
                <label className={labelClassName} htmlFor="report-person">
                    Osoba
                </label>
                <select
                    id="report-person"
                    value={value.userId}
                    onChange={(event) => set({ userId: event.target.value })}
                    className={selectClassName}
                >
                    <option value="">{users.isLoading ? 'Ładowanie osób...' : 'Wszystkie osoby'}</option>
                    {sortedUsers.map((user) => (
                        <option key={user.id} value={user.id}>
                            {user.name}
                        </option>
                    ))}
                </select>
            </div>
        </>
    )
}

export default ReportCompletedFilters
