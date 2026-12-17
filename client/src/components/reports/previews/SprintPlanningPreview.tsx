import React from 'react'
import type { ReportSprintsDto } from '../../../types/report'
import SprintPlanningView from './SprintPlanningView'

// Przykładowe dane podglądu (nie z API).
const sampleReport: ReportSprintsDto = {
    createdAt: '2026-11-17T12:00:00Z',
    sprint: { id: 'sprint-9', name: 'Sprint 9' },
    project: { id: 'adoddle', name: 'Adoddle' },
    recommendedMinHours: 31,
    recommendedMaxHours: 42,
    averageSprintHours: 37,
    plannedHours: 48,
    plannedCount: 22,
    overloadHours: 6,
    status: 'Overloaded',
    pastSprints: [
        { id: 'sprint-8', name: 'Sprint 8', totalHours: 42 },
        { id: 'sprint-7', name: 'Sprint 7', totalHours: 36 },
        { id: 'sprint-6', name: 'Sprint 6', totalHours: 40 },
        { id: 'sprint-5', name: 'Sprint 5', totalHours: 31 },
        { id: 'sprint-4', name: 'Sprint 4', totalHours: 39 },
        { id: 'sprint-3', name: 'Sprint 3', totalHours: 34 },
    ],
}

/** Podgląd w popupie „Wygeneruj raport”: zawsze te same przykładowe dane. */
const SprintPlanningPreview: React.FC = () => <SprintPlanningView report={sampleReport} />

export default SprintPlanningPreview
