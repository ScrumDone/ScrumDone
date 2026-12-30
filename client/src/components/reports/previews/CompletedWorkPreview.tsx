import React from 'react'
import type { CompletedAssignment, ReportCompletedDto } from '../../../types/report'
import CompletedWorkView from './CompletedWorkView'

// Przykładowe dane podglądu (nie z API).
const people = {
    eb: { id: 'eb', name: 'Eryk Baczyński' },
    ar: { id: 'ar', name: 'Aleksander Radecki' },
    jb: { id: 'jb', name: 'Jan Baczyński' },
}

const task = (name: string, person: keyof typeof people, day: string, hours: number, projectName: string): CompletedAssignment => ({
    id: name,
    name,
    description: null,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: `2026-10-${day}T12:00:00Z`,
    dueDate: null,
    timeEstimate: hours,
    status: { id: 'done', name: 'Done', hexColor: '#22C55E' },
    priority: null,
    assignees: [people[person]],
    labels: [],
    projectId: projectName,
    projectName,
    sprintId: null,
})

const sampleReport: ReportCompletedDto = {
    createdAt: '2026-10-28T12:00:00Z',
    period: { from: '2026-10-01T00:00:00', to: '2026-10-28T23:59:59' },
    scope: { companyId: 'acme', companyName: 'Acme sp. z o.o.', projectId: null, projectName: null, userId: null, userName: null },
    totals: { completedCount: 46, estimateHours: 118, projectCount: 2 },
    // W podglądzie są tylko zadania widoczne przed „Pokaż wszystkie”, liczby obejmują wszystkie.
    projects: [
        {
            projectId: 'adoddle',
            name: 'Adoddle',
            completedCount: 31,
            estimateHours: 82,
            assignments: [
                task('Logowanie przez Google', 'eb', '27', 5, 'Adoddle'),
                task('Widok koszyka – wersja mobilna', 'ar', '24', 8, 'Adoddle'),
                task('Poprawki walidacji formularza', 'jb', '22', 3, 'Adoddle'),
            ],
        },
        {
            projectId: 'nexus',
            name: 'Nexus',
            completedCount: 15,
            estimateHours: 36,
            assignments: [
                task('Raport sprzedaży miesięcznej', 'ar', '26', 6, 'Nexus'),
                task('Schemat bazy danych', 'eb', '15', 4, 'Nexus'),
            ],
        },
    ],
}

/** Podgląd w popupie „Wygeneruj raport”: zawsze te same przykładowe dane. */
const CompletedWorkPreview: React.FC = () => <CompletedWorkView report={sampleReport} />

export default CompletedWorkPreview
