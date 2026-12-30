import React from 'react'
import type { ProjectAtRiskItem, ReportProjectsAtRiskDto } from '../../../types/report'
import ProjectsAtRiskView from './ProjectsAtRiskView'

// Przykładowe dane podglądu (nie z API).
const project = (
    name: string,
    status: ProjectAtRiskItem['status'],
    timeElapsedPct: number,
    workDonePct: number,
    plannedEndDate: string,
    forecastEndDate: string,
    delayDays: number,
): ProjectAtRiskItem => ({
    projectId: name,
    name,
    hexColor: '',
    startDate: '2026-06-01',
    plannedEndDate,
    timeElapsedPct,
    workDonePct,
    doneHours: workDonePct,
    totalHours: 100,
    remainingHours: 100 - workDonePct,
    forecastEndDate,
    delayDays,
    status,
    unestimatedCount: 0,
})

const sampleReport: ReportProjectsAtRiskDto = {
    generatedAt: '2026-10-29',
    summary: { atRisk: 2, watch: 1, onTrack: 1 },
    projects: [
        project('Portal klienta', 'AtRisk', 70, 28, '2027-01-20', '2027-04-05', 75),
        project('Nexus', 'AtRisk', 65, 41, '2026-11-30', '2026-12-22', 22),
        project('Adoddle', 'Watch', 70, 62, '2026-12-15', '2026-12-23', 8),
        project('Aplikacja HR', 'OnTrack', 40, 46, '2027-02-28', '2027-02-10', 0),
    ],
}

/** Podgląd w popupie „Wygeneruj raport”: zawsze te same przykładowe dane. */
const ProjectsAtRiskPreview: React.FC = () => <ProjectsAtRiskView report={sampleReport} />

export default ProjectsAtRiskPreview
