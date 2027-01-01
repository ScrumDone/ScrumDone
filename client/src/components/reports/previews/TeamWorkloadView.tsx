import React from 'react'
import { getInitialsFromName } from '../../../hooks/users/useCurrentUser'
import type { ReportWorkloadDto, UserWorkload, UserWorkloadStatus } from '../../../types/report'
import { formatValue } from '../../charts/chartTheme'
import Avatar from '../../common/Avatar'
import { PreviewCard } from './ReportPreviewParts'

/** Gdy nie znamy koloru projektu. */
const FALLBACK_PROJECT_COLOR = 'var(--color-slate-400)'

const hoursClass: Record<UserWorkloadStatus, string> = {
    Overloaded: 'text-scrumdone-red-600',
    Underloaded: 'text-green-700',
    OK: 'text-slate-900',
}

interface TeamWorkloadViewProps {
    report: Pick<ReportWorkloadDto, 'capacityHours' | 'projects' | 'usersWorkloads'>
    subtitle: string
    /** Id projektu → kolor. */
    projectColors: Map<string, string>
}

/** Wygląd raportu „Obciążenie zespołu”. Wspólny dla podglądu z przykładowymi danymi i raportu z API. */
const TeamWorkloadView: React.FC<TeamWorkloadViewProps> = ({ report, subtitle, projectColors }) => {
    const people = [...report.usersWorkloads].sort((a, b) => b.openHours - a.openHours)
    const overloaded = people.filter((person) => person.userStatus === 'Overloaded')
    const underloaded = people.filter((person) => person.userStatus === 'Underloaded')
    // Wspólna skala pasków. Pojemność wypada w 2/3 szerokości, chyba że ktoś ma tyle godzin, że by się nie zmieścił.
    const scaleHours = Math.max(report.capacityHours * 1.5, ...people.map((person) => person.openHours))
    // Projekt bez godzin nie ma koloru na żadnym pasku, więc w legendzie tylko by mylił.
    const visibleProjects = report.projects.filter(({ projectId }) =>
        people.some((person) => person.byProject.some((project) => project.projectId === projectId && project.hours > 0)),
    )
    const getColor = (projectId: string) => projectColors.get(projectId) ?? FALLBACK_PROJECT_COLOR

    return (
        <PreviewCard title="Obciążenie zespołu" subtitle={subtitle}>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-slate-600">
                {visibleProjects.map((project) => (
                    <li key={project.projectId} className="flex items-center gap-1.5">
                        <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 rounded-[2px]"
                            style={{ backgroundColor: getColor(project.projectId) }}
                        />
                        {project.projectName}
                    </li>
                ))}
                <li className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="w-4 border-t-2 border-dashed border-slate-900" />
                    pojemność sprintu {formatValue(report.capacityHours, 'h')}
                </li>
            </ul>

            <ul>
                {people.map((person) => (
                    <PersonRow key={person.userSummary.id} person={person} scaleHours={scaleHours} getColor={getColor} />
                ))}
            </ul>

            <div className="grid grid-cols-2 gap-4 text-[14px]">
                {overloaded.length > 0 && (
                    <p className="rounded-xl bg-scrumdone-red-100 px-5 py-3.5 text-red-800">
                        {overloaded.length === 1 ? 'Przeciążony' : 'Przeciążeni'}:{' '}
                        {overloaded
                            .map((p) => `${p.userSummary.name} (+${formatValue(p.openHours - p.capacityHours, 'h')} ponad pojemność)`)
                            .join(', ')}
                    </p>
                )}
                {underloaded.length > 0 && (
                    <p className="rounded-xl bg-scrumdone-green-100 px-5 py-3.5 text-green-800">
                        Wolne moce:{' '}
                        {underloaded
                            .map((p) => `${p.userSummary.name} (ok. ${formatValue(Math.round(p.capacityHours - p.openHours), 'h')})`)
                            .join(', ')}
                    </p>
                )}
            </div>
        </PreviewCard>
    )
}

interface PersonRowProps {
    person: UserWorkload
    scaleHours: number
    getColor: (projectId: string) => string
}

const PersonRow: React.FC<PersonRowProps> = ({ person, scaleHours, getColor }) => {
    const toPercent = (hours: number) => `${(hours / scaleHours) * 100}%`
    const projects = person.byProject.filter((project) => project.hours > 0)
    const describe = (project: (typeof projects)[number]) => `${project.projectName}: ${formatValue(project.hours, 'h')}`

    return (
        <li className="grid grid-cols-[245px_minmax(0,1fr)_150px] items-center gap-4 border-b border-slate-100 py-3.5 text-[15px]">
            <div className="flex min-w-0 items-center gap-2.5">
                <Avatar initials={getInitialsFromName(person.userSummary.name)} size="sm" className="shrink-0" imageSrc={person.userSummary.profilePictureUrl ?? null} />
                <span className="min-w-0 wrap-break-word">{person.userSummary.name}</span>
            </div>

            <div
                className="relative h-5 rounded-md bg-slate-100"
                role="img"
                aria-label={projects.length > 0 ? projects.map(describe).join(', ') : 'Brak godzin'}
            >
                <div className="flex h-full overflow-hidden rounded-md" style={{ width: toPercent(person.openHours) }}>
                    {projects.map((project) => (
                        <div
                            key={project.projectId}
                            title={describe(project)}
                            style={{ flexGrow: project.hours, flexBasis: 0, backgroundColor: getColor(project.projectId) }}
                        />
                    ))}
                </div>
                <div
                    className="absolute -inset-y-2 border-l-2 border-dashed border-slate-900"
                    style={{ left: toPercent(person.capacityHours) }}
                />
            </div>

            <span className="whitespace-nowrap">
                <span className={hoursClass[person.userStatus]}>{formatValue(person.openHours, 'h')}</span> • {person.openCount} zad.
            </span>
        </li>
    )
}

export default TeamWorkloadView
