import React from 'react'
import type { ProjectAtRiskItem, ProjectRiskStatus, ReportProjectsAtRiskDto } from '../../../types/report'
import { formatCount, formatDate, formatDays } from './reportFormat'
import { Badge, Kpi, MiniBar, PreviewCard, Td, Th } from './ReportPreviewParts'

type Tone = 'red' | 'amber' | 'green' | 'default'

interface StatusStyle {
    label: string
    tone: Tone
    /** Kolor paska „praca”. */
    barClass: string
    /** Kolor prognozy. */
    textClass: string
    /** Kolejność w tabeli: najbardziej zagrożone na górze. */
    rank: number
}

const STATUS: Record<ProjectRiskStatus, StatusStyle> = {
    AtRisk: { label: 'Zagrożony', tone: 'red', barClass: 'bg-scrumdone-red-500', textClass: 'text-scrumdone-red-600', rank: 0 },
    Watch: { label: 'Do obserwacji', tone: 'amber', barClass: 'bg-scrumdone-yellow-500', textClass: 'text-scrumdone-yellow-500', rank: 1 },
    OnTrack: { label: 'Zgodnie z planem', tone: 'green', barClass: 'bg-scrumdone-green-500', textClass: 'text-scrumdone-green-500', rank: 2 },
    'No Schedule': { label: 'Brak terminu', tone: 'default', barClass: 'bg-slate-300', textClass: 'text-slate-400', rank: 3 },
}

/**
 * Backend sortuje tylko po dniach opóźnienia, więc „Do obserwacji” z kilkoma dniami wyszedłby nad „Zagrożony”,
 * któremu czas mocno ucieka przed pracą. Najpierw status, potem dni opóźnienia, potem przewaga czasu nad pracą.
 */
const byRisk = (a: ProjectAtRiskItem, b: ProjectAtRiskItem) =>
    STATUS[a.status].rank - STATUS[b.status].rank ||
    b.delayDays - a.delayDays ||
    b.timeElapsedPct - b.workDonePct - (a.timeElapsedPct - a.workDonePct) ||
    a.name.localeCompare(b.name, 'pl')

/** Daty z backendu są bez godziny. Doklejona północ czyta je w lokalnej strefie, więc dzień się nie przesuwa. */
const formatDay = (date: string) => formatDate(`${date}T00:00:00`)

interface ProjectsAtRiskViewProps {
    report: ReportProjectsAtRiskDto
}

/** Wygląd raportu „Projekty zagrożone opóźnieniem”. Wspólny dla podglądu z przykładowymi danymi i raportu z API. */
const ProjectsAtRiskView: React.FC<ProjectsAtRiskViewProps> = ({ report }) => {
    const projects = [...report.projects].sort(byRisk)

    return (
        <PreviewCard
            title="Projekty zagrożone opóźnieniem"
            subtitle={`Aktywne projekty • postęp pracy vs upływ czasu • ${formatDay(report.generatedAt)}`}
        >
            <div className="grid grid-cols-3 gap-3">
                <Kpi label="Zagrożone" value={report.summary.atRisk} tone="red" />
                <Kpi label="Do obserwacji" value={report.summary.watch} tone="amber" />
                <Kpi label="Zgodnie z planem" value={report.summary.onTrack} tone="green" />
            </div>

            <table className="w-full border-collapse">
                <thead>
                    <tr>
                        <Th>Projekt</Th>
                        <Th className="w-[260px]">Czas vs praca</Th>
                        <Th>Planowany koniec</Th>
                        <Th>Prognoza</Th>
                        <Th>Status</Th>
                    </tr>
                </thead>
                <tbody>
                    {projects.map((project) => (
                        <ProjectRow key={project.projectId} project={project} />
                    ))}
                </tbody>
            </table>

            <p className="m-0 text-[12px] text-slate-500">
                Prognoza = pozostałe godziny z estymat ÷ dotychczasowe tempo (godziny zrobione na dzień od startu projektu).
            </p>
        </PreviewCard>
    )
}

const ProjectRow: React.FC<{ project: ProjectAtRiskItem }> = ({ project }) => {
    const style = STATUS[project.status]
    const hasSchedule = project.status !== 'No Schedule'

    return (
        <tr>
            <Td className="py-3 text-[14px]">
                {project.name}
                {project.unestimatedCount > 0 && (
                    <p className="m-0 text-[12px] text-slate-500">
                        {formatCount(project.unestimatedCount, 'zadanie', 'zadania', 'zadań')} bez estymaty
                    </p>
                )}
            </Td>
            <Td>
                <div className="flex flex-col gap-1 text-[11px] text-slate-500">
                    {hasSchedule && <BarRow label="czas" percent={project.timeElapsedPct} barClass="bg-slate-400" />}
                    <BarRow label="praca" percent={project.workDonePct} barClass={style.barClass} />
                </div>
            </Td>
            <Td>{hasSchedule ? formatDay(project.plannedEndDate) : '—'}</Td>
            <Td>
                {project.forecastEndDate ? (
                    <>
                        <span className={style.textClass}>ok. {formatDay(project.forecastEndDate)}</span>
                        {project.delayDays > 0 && (
                            <p className="m-0 text-[12px] text-slate-500">+{formatDays(project.delayDays)}</p>
                        )}
                    </>
                ) : (
                    <span className="text-slate-400">{hasSchedule ? 'brak danych' : '—'}</span>
                )}
            </Td>
            <Td>
                <Badge tone={style.tone}>{style.label}</Badge>
            </Td>
        </tr>
    )
}

const BarRow: React.FC<{ label: string; percent: number; barClass: string }> = ({ label, percent, barClass }) => (
    <div className="grid grid-cols-[34px_1fr_32px] items-center gap-2">
        <span>{label}</span>
        <MiniBar percent={percent} colorClass={barClass} />
        <span className="text-right">{percent}%</span>
    </div>
)

export default ProjectsAtRiskView
