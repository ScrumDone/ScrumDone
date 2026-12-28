import React from 'react'
import type { ReportVelocityDto } from '../../../types/report'
import TeamVelocityView from './TeamVelocityView'

// Przykładowe dane podglądu (nie z API).
const sprint = (number: number, startDate: string, endDate: string, plannedHours: number, doneHours: number) => ({
    id: `sprint-${number}`,
    name: `Sprint ${number}`,
    startDate,
    endDate,
    plannedHours,
    doneHours,
})

const sampleReport: ReportVelocityDto = {
    createdAt: '2026-11-17T12:00:00Z',
    project: { id: 'portal', name: 'Portal klienta' },
    sprints: [
        sprint(2, '2026-08-18T12:00:00Z', '2026-09-01T12:00:00Z', 38, 34),
        sprint(3, '2026-09-01T12:00:00Z', '2026-09-15T12:00:00Z', 40, 38),
        sprint(4, '2026-09-15T12:00:00Z', '2026-09-29T12:00:00Z', 42, 32),
        sprint(5, '2026-09-29T12:00:00Z', '2026-10-13T12:00:00Z', 40, 40),
        sprint(6, '2026-10-13T12:00:00Z', '2026-10-27T12:00:00Z', 44, 36),
        sprint(7, '2026-10-27T12:00:00Z', '2026-11-10T12:00:00Z', 44, 42),
    ],
    averageVelocityHours: 37,
    minVelocityHours: 32,
    maxVelocityHours: 42,
    backlogRemainingHours: 185,
    sprintsRemaining: 5,
    sprintLengthDays: 14,
    expectedFinishDate: '2027-01-06T12:00:00Z',
    forecastFinishDate: '2027-01-19T12:00:00Z',
    delayDays: 13,
}

/** Podgląd w popupie „Wygeneruj raport”: zawsze te same przykładowe dane. */
const TeamVelocityPreview: React.FC = () => <TeamVelocityView report={sampleReport} />

export default TeamVelocityPreview
