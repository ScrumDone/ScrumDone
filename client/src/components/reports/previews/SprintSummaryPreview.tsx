import React from 'react'
import type { ReportSprintBurnupDto, UnfinishedAssignment } from '../../../types/report'
import SprintSummaryView from './SprintSummaryView'

// Przykładowe dane podglądu (nie z API).
const STATUS = {
    todo: { name: 'To Do', hexColor: '#D1D5DB' },
    inProgress: { name: 'In Progress', hexColor: '#3B82F6' },
    inReview: { name: 'In Review', hexColor: '#EAB308' },
    done: { name: 'Done', hexColor: '#22C55E' },
    blocked: { name: 'Blocked', hexColor: '#EF4444' },
}

const PRIORITY = {
    high: { name: 'High', hexColor: '#EF4444' },
    medium: { name: 'Medium', hexColor: '#F59E0B' },
    low: { name: 'Low', hexColor: '#10B981' },
}

const doneByDay = [0, 2, 6, 9, 12, 16, 20, 24, 27, 30, 33, 36, 38, 40, 42]

const task = (
    name: string,
    status: keyof typeof STATUS,
    overduePriority?: keyof typeof PRIORITY,
): UnfinishedAssignment => ({
    id: name,
    name,
    status: STATUS[status],
    priority: overduePriority ? PRIORITY[overduePriority] : null,
    dueDate: overduePriority ? '2026-10-15T00:00:00Z' : '2026-10-30T00:00:00Z',
    isOverdue: Boolean(overduePriority),
})

const sampleReport: ReportSprintBurnupDto = {
    sprint: { id: 'sprint-7', name: 'Sprint 7', startDate: '2026-10-06T00:00:00Z', endDate: '2026-10-20T00:00:00Z' },
    project: { id: 'adoddle', name: 'Adoddle' },
    generatedAt: '2026-10-21T12:00:00Z',
    planned: { count: 24, hours: 55 },
    done: { count: 18, hours: 42 },
    completionPct: 76,
    overdueCount: 3,
    statusBreakdown: [
        { statusId: 'done', ...STATUS.done, count: 18 },
        { statusId: 'in-progress', ...STATUS.inProgress, count: 2 },
        { statusId: 'in-review', ...STATUS.inReview, count: 2 },
        { statusId: 'blocked', ...STATUS.blocked, count: 1 },
        { statusId: 'todo', ...STATUS.todo, count: 1 },
    ],
    burnup: doneByDay.map((doneHours, index) => ({
        day: index + 1,
        date: `2026-10-${String(6 + index).padStart(2, '0')}T00:00:00`,
        scopeHours: index < 3 ? 50 : 55,
        doneHours,
    })),
    scopeChanges: [{ day: 4, deltaHours: 5 }],
    unfinished: [
        task('Integracja z płatnościami', 'inProgress', 'high'),
        task('Baner cookies', 'todo', 'medium'),
        task('Widok koszyka – wersja mobilna', 'inReview', 'low'),
        task('Eksport faktur do CSV', 'inProgress'),
        task('Testy formularza rejestracji', 'inReview'),
        task('Migracja bazy klientów', 'blocked'),
    ],
    unfinishedTotal: 6,
}

/** Podgląd w popupie „Wygeneruj raport”: zawsze te same przykładowe dane. */
const SprintSummaryPreview: React.FC = () => <SprintSummaryView report={sampleReport} />

export default SprintSummaryPreview
