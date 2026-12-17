import React from 'react'
import type { ReportWorkloadDto, UserWorkload, UserWorkloadStatus } from '../../../types/report'
import TeamWorkloadView from './TeamWorkloadView'

// Przykładowe dane podglądu (nie z API).
const projectNames = { adoddle: 'Adoddle', nexus: 'Nexus', portal: 'Portal klienta' }
type SampleProjectId = keyof typeof projectNames

const projectColors = new Map<string, string>([
    ['adoddle', 'var(--color-scrumdone-blue-main)'],
    ['nexus', 'var(--color-scrumdone-purple-600)'],
    ['portal', 'var(--color-scrumdone-orange)'],
])

const person = (
    name: string,
    userStatus: UserWorkloadStatus,
    parts: [projectId: SampleProjectId, hours: number, count: number][],
): UserWorkload => ({
    userSummary: { id: name, name },
    capacityHours: 40,
    openHours: parts.reduce((sum, [, hours]) => sum + hours, 0),
    openCount: parts.reduce((sum, [, , count]) => sum + count, 0),
    byProject: parts.map(([projectId, hours, count]) => ({ projectId, projectName: projectNames[projectId], hours, count })),
    userStatus,
})

const sampleReport: ReportWorkloadDto = {
    generatedAt: '2026-11-17T12:00:00Z',
    capacityHours: 40,
    projectName: projectNames.adoddle,
    projects: Object.entries(projectNames).map(([projectId, projectName]) => ({ projectId, projectName })),
    usersWorkloads: [
        person('Tomasz Wójcik', 'Overloaded', [['adoddle', 30, 5], ['nexus', 22, 4]]),
        person('Magdalena Kamińska', 'OK', [['nexus', 20, 4], ['portal', 18, 3]]),
        person('Michał Zieliński', 'OK', [['adoddle', 16, 3], ['portal', 15, 3]]),
        person('Natalia Szymańska', 'OK', [['portal', 18, 4]]),
        person('Karolina Dąbrowska', 'Underloaded', [['adoddle', 6, 1]]),
    ],
}

/** Podgląd w popupie „Wygeneruj raport”: zawsze te same przykładowe dane, niezależnie od projektu. */
const TeamWorkloadPreview: React.FC = () => (
    <TeamWorkloadView
        report={sampleReport}
        subtitle="Zadania z trwających sprintów • suma estymat (h) • wszystkie projekty"
        projectColors={projectColors}
    />
)

export default TeamWorkloadPreview
