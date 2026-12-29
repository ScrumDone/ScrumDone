import React, { useState } from 'react'
import { getInitialsFromName } from '../../../hooks/users/useCurrentUser'
import type { CompletedAssignment, CompletedProject, ReportCompletedDto } from '../../../types/report'
import { formatValue } from '../../charts/chartTheme'
import Avatar from '../../common/Avatar'
import { formatCount, formatDate } from './reportFormat'
import { Kpi, PreviewCard } from './ReportPreviewParts'

/** Tyle zadań każdego projektu widać od razu. Resztę rozwija „Pokaż wszystkie”. */
const TASKS_PER_PROJECT = 3

const formatDayMonth = (date: string) => new Date(date).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' })

function describePeriod({ from, to }: ReportCompletedDto['period']) {
    if (from && to) return `${formatDayMonth(from)} – ${formatDate(to)}`
    if (from) return `od ${formatDate(from)}`
    if (to) return `do ${formatDate(to)}`
    return 'cały okres'
}

function describeScope({ companyName, projectName }: ReportCompletedDto['scope']) {
    if (projectName) return `projekt ${projectName}`
    if (companyName) return `wszystkie projekty klienta ${companyName}`
    return 'wszystkie projekty'
}

const formatTasks = (count: number) => formatCount(count, 'zadanie', 'zadania', 'zadań')

interface CompletedWorkViewProps {
    report: ReportCompletedDto
    /** Imię i nazwisko, gdy raport jest zawężony do jednej osoby. */
    personName?: string | undefined
}

/** Wygląd raportu „Co zostało zrobione”. Wspólny dla podglądu z przykładowymi danymi i raportu z API. */
const CompletedWorkView: React.FC<CompletedWorkViewProps> = ({ report, personName }) => {
    const [showAll, setShowAll] = useState(false)
    const visibleCount = report.projects.reduce((sum, p) => sum + Math.min(p.assignments.length, TASKS_PER_PROJECT), 0)
    const hasHidden = report.totals.completedCount > visibleCount

    const subtitle = [describePeriod(report.period), describeScope(report.scope), personName].filter(Boolean).join(' • ')

    return (
        <PreviewCard title="Co zostało zrobione" subtitle={subtitle}>
            <div className="grid grid-cols-3 gap-3">
                <Kpi label="Ukończone zadania" value={report.totals.completedCount} />
                <Kpi label="Suma estymat" value={formatValue(report.totals.estimateHours, 'h')} />
                <Kpi label="Projekty" value={report.totals.projectCount} />
            </div>

            {report.projects.length === 0 ? (
                <p className="m-0 py-8 text-center text-[14px] text-slate-500">W tym okresie nie ukończono żadnych zadań.</p>
            ) : (
                <div className="flex flex-col gap-5">
                    {report.projects.map((project) => (
                        <ProjectSection key={project.projectId} project={project} showAll={showAll} />
                    ))}
                </div>
            )}

            {(hasHidden || showAll) && (
                <button
                    type="button"
                    onClick={() => setShowAll((value) => !value)}
                    className="cursor-pointer self-start text-[14px] text-scrumdone-blue-main hover:underline print:hidden"
                >
                    {showAll ? 'Pokaż mniej' : `Pokaż wszystkie ${formatTasks(report.totals.completedCount)}`}
                </button>
            )}
        </PreviewCard>
    )
}

const ProjectSection: React.FC<{ project: CompletedProject; showAll: boolean }> = ({ project, showAll }) => {
    // Wszystkie zadania są w HTML, a te ponad limit tylko ukryte na ekranie – w druku widać całą listę.
    const isHiddenOnScreen = (index: number) => !showAll && index >= TASKS_PER_PROJECT

    return (
        <section>
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-2 text-[15px]">
                <span className="text-slate-800">{project.name}</span>
                <span className="text-[13px] text-slate-500">
                    {formatTasks(project.completedCount)} • {formatValue(project.estimateHours, 'h')}
                </span>
            </div>
            <ul className="m-0 list-none p-0">
                {project.assignments.map((assignment, index) => (
                    <TaskRow key={assignment.id} assignment={assignment} hiddenOnScreen={isHiddenOnScreen(index)} />
                ))}
            </ul>
        </section>
    )
}

const TaskRow: React.FC<{ assignment: CompletedAssignment; hiddenOnScreen: boolean }> = ({ assignment, hiddenOnScreen }) => {
    const [first, ...others] = assignment.assignees

    return (
        <li className={`${hiddenOnScreen ? 'hidden print:grid' : 'grid'} grid-cols-[minmax(0,1fr)_240px_110px_60px] items-center gap-4 border-b border-slate-100 py-2.5 text-[14px]`}>
            <span className="min-w-0 wrap-break-word">{assignment.name}</span>
            <span className="flex min-w-0 items-center gap-2 text-slate-700">
                {first ? (
                    <>
                        <Avatar initials={getInitialsFromName(first.name)} size="xs" className="shrink-0" />
                        <span className="min-w-0 truncate" title={assignment.assignees.map((p) => p.name).join(', ')}>
                            {first.name}
                            {others.length > 0 && <span className="text-slate-500"> +{others.length}</span>}
                        </span>
                    </>
                ) : (
                    <span className="text-slate-400">nieprzypisane</span>
                )}
            </span>
            {/* Endpoint nie zwraca daty ukończenia. Ostatnia zmiana zadania jest jej najbliższa. */}
            <span className="text-slate-600">{formatDate(assignment.updatedAt)}</span>
            <span className="text-right text-slate-600">
                {assignment.timeEstimate !== null ? formatValue(assignment.timeEstimate, 'h') : '—'}
            </span>
        </li>
    )
}

export default CompletedWorkView
