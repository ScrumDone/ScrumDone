import type { PagedResult } from '../types/api'
import type { Assignment, AssignmentPriority, AssignmentStatus } from '../types/assignment'
import type { MessageDto } from '../types/message'
import type { ProjectDetail, ProjectListItem } from '../types/project'
import type {
    CompletedAssignment,
    ReportCompletedDto,
    ReportEnvelope,
    ReportSprintBurnupDto,
    ReportSprintsDto,
    ReportVelocityDto,
    ReportWorkloadDto,
    SavedReportSummary,
    UnfinishedAssignment,
    UserWorkload,
} from '../types/report'
import type { SprintSummary } from '../types/sprint'

/**
 * Fabryki danych testowych: pełny, poprawny obiekt z API, w którym test nadpisuje tylko to, co go interesuje.
 * Dzięki temu test pokazuje, co jest ważne (np. `makeAssignment({ dueDate: null })`), a nie 20 pól.
 */

export function paged<T>(items: T[], overrides: Partial<PagedResult<T>> = {}): PagedResult<T> {
    return {
        items,
        page: 1,
        pageSize: Math.max(items.length, 10),
        totalCount: items.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
        ...overrides,
    }
}

export const STATUS_TODO: AssignmentStatus = { id: 'st-todo', name: 'Do zrobienia', hexColor: '#94A3B8', order: 1 }
export const STATUS_IN_PROGRESS: AssignmentStatus = { id: 'st-progress', name: 'W trakcie', hexColor: '#0EA5E9', order: 2 }
export const STATUS_DONE: AssignmentStatus = { id: 'st-done', name: 'Zrobione', hexColor: '#22C55E', order: 3 }
export const STATUSES = [STATUS_TODO, STATUS_IN_PROGRESS, STATUS_DONE]

export const PRIORITY_LOW: AssignmentPriority = { id: 'pr-low', name: 'Niski', hexColor: '#22C55E', order: 1 }
export const PRIORITY_HIGH: AssignmentPriority = { id: 'pr-high', name: 'Wysoki', hexColor: '#EF4444', order: 3 }
export const PRIORITIES = [PRIORITY_LOW, PRIORITY_HIGH]

let sequence = 0
const nextId = (prefix: string) => `${prefix}-${++sequence}`

export function makeAssignment(overrides: Partial<Assignment> = {}): Assignment {
    return {
        id: nextId('task'),
        name: 'Zadanie testowe',
        description: '',
        createdAt: '2026-05-01T08:00:00Z',
        updatedAt: '2026-05-01T08:00:00Z',
        dueDate: null,
        timeEstimate: null,
        status: STATUS_TODO,
        priority: null,
        assignees: [],
        labels: [],
        subtaskIds: [],
        projectId: 'project-1',
        projectName: 'Projekt testowy',
        sprintId: null,
        sprintName: null,
        parentAssignmentId: null,
        ...overrides,
    }
}

export function makeMessage(overrides: Partial<MessageDto> = {}): MessageDto {
    return {
        id: nextId('msg'),
        parentMessageId: null,
        isEdited: false,
        isDeleted: false,
        text: 'Wiadomość',
        reactions: { reactionCounts: [] },
        authorProfile: { id: 'user-1', name: 'Anna Testowa' },
        createdAt: '2026-05-01T08:00:00Z',
        updatedAt: '2026-05-01T08:00:00Z',
        ...overrides,
    }
}

export function makeProjectListItem(overrides: Partial<ProjectListItem> = {}): ProjectListItem {
    return {
        id: nextId('project'),
        name: 'Projekt testowy',
        description: '',
        hexColor: '#0072B2',
        isActive: true,
        isSetToScrum: true,
        createdAt: '2026-05-01T08:00:00Z',
        updatedAt: '2026-05-01T08:00:00Z',
        startDate: null,
        expectedFinishDate: null,
        companyId: null,
        companyName: null,
        teamMemberCount: 1,
        assignmentCount: 0,
        assignmentStatusCounts: [],
        ...overrides,
    }
}

export function makeProjectDetail(overrides: Partial<ProjectDetail> = {}): ProjectDetail {
    const { teamMembers = [{ id: 'user-1', name: 'Anna Testowa' }], sprints = [], ...rest } = overrides
    return {
        ...makeProjectListItem(),
        id: 'project-1',
        startDate: '2026-05-01T00:00:00Z',
        teamMembers,
        sprints,
        ...rest,
    }
}

export function makeSprintSummary(overrides: Partial<SprintSummary> = {}): SprintSummary {
    return {
        id: nextId('sprint'),
        name: 'Sprint 1',
        state: 'Active',
        createdAt: '2026-05-01T08:00:00Z',
        startDate: '2026-05-01T00:00:00Z',
        endDate: '2026-05-15T00:00:00Z',
        isKanban: false,
        assignmentCount: 0,
        completedCount: 0,
        ...overrides,
    }
}

export function makeUserWorkload(id: string, name: string, overrides: Partial<UserWorkload> = {}): UserWorkload {
    return {
        userSummary: { id, name },
        capacityHours: 40,
        openHours: 30,
        openCount: 3,
        byProject: [{ projectId: 'p1', projectName: 'Sklep', hours: 30, count: 3 }],
        userStatus: 'OK',
        ...overrides,
    }
}

/** Świeży raport w opakowaniu z backendu. */
export function envelope<T>(data: T, reportId = 'r1'): ReportEnvelope<T> {
    return { reportId, isSaved: false, data }
}

export function makeSavedReport(overrides: Partial<SavedReportSummary> = {}): SavedReportSummary {
    return {
        id: 'r1',
        name: 'Tempo – maj',
        type: 'SprintsVelocity',
        author: { id: 'user-1', name: 'Anna Testowa' },
        createdAt: '2026-05-20T10:00:00Z',
        ...overrides,
    }
}

export function makeWorkloadReport(overrides: Partial<ReportWorkloadDto> = {}): ReportWorkloadDto {
    return {
        generatedAt: '2026-05-20T10:00:00Z',
        capacityHours: 40,
        projectName: 'Sklep',
        projects: [{ projectId: 'p1', projectName: 'Sklep' }],
        usersWorkloads: [],
        ...overrides,
    }
}

export function makeCompletedAssignment(overrides: Partial<CompletedAssignment> = {}): CompletedAssignment {
    return {
        id: nextId('done'),
        name: 'Ukończone zadanie',
        description: null,
        createdAt: '2026-05-01T08:00:00Z',
        updatedAt: '2026-05-10T08:00:00Z',
        dueDate: null,
        timeEstimate: null,
        status: STATUS_DONE,
        priority: null,
        assignees: [],
        labels: [],
        projectId: 'p1',
        projectName: 'Sklep',
        sprintId: null,
        ...overrides,
    }
}

/** Raport z podanych projektów; sumy liczą się z zadań, tak jak na backendzie. */
export function makeCompletedReport(projects: { id: string; name: string; assignments: CompletedAssignment[] }[]): ReportCompletedDto {
    const sumHours = (items: CompletedAssignment[]) => items.reduce((sum, item) => sum + (item.timeEstimate ?? 0), 0)
    const all = projects.flatMap((project) => project.assignments)
    return {
        createdAt: '2026-05-20T10:00:00Z',
        period: { from: null, to: null },
        scope: { companyId: null, companyName: null, projectId: null, projectName: null, userId: null, userName: null },
        totals: { completedCount: all.length, estimateHours: sumHours(all), projectCount: projects.length },
        projects: projects.map(({ id, name, assignments }) => ({
            projectId: id,
            name,
            completedCount: assignments.length,
            estimateHours: sumHours(assignments),
            assignments,
        })),
    }
}

export function makeUnfinished(overrides: Partial<UnfinishedAssignment> = {}): UnfinishedAssignment {
    return {
        id: nextId('unfinished'),
        name: 'Niedokończone zadanie',
        status: { name: 'In Progress', hexColor: '#0EA5E9' },
        priority: null,
        dueDate: null,
        isOverdue: false,
        ...overrides,
    }
}

export function makeBurnupReport(overrides: Partial<ReportSprintBurnupDto> = {}): ReportSprintBurnupDto {
    return {
        sprint: { id: 's1', name: 'Sprint 7', startDate: '2026-05-11T00:00:00Z', endDate: '2026-05-24T00:00:00Z' },
        project: { id: 'p1', name: 'Sklep' },
        generatedAt: '2026-05-20T10:00:00Z',
        planned: { count: 8, hours: 40 },
        done: { count: 5, hours: 26 },
        completionPct: 65,
        overdueCount: 0,
        statusBreakdown: [{ statusId: 'done', name: 'Done', hexColor: '#22C55E', count: 5 }],
        burnup: [],
        scopeChanges: [],
        unfinished: [],
        unfinishedTotal: 0,
        ...overrides,
    }
}

export function makeVelocityReport(overrides: Partial<ReportVelocityDto> = {}): ReportVelocityDto {
    return {
        createdAt: '2026-05-20T10:00:00Z',
        project: { id: 'p1', name: 'Sklep' },
        sprints: [
            { id: 's1', name: 'Sprint 1', startDate: '2026-05-01T00:00:00Z', endDate: '2026-05-14T00:00:00Z', plannedHours: 40, doneHours: 30 },
        ],
        averageVelocityHours: 30,
        minVelocityHours: 25,
        maxVelocityHours: 35,
        backlogRemainingHours: 60,
        sprintsRemaining: 2,
        sprintLengthDays: 14,
        expectedFinishDate: '2026-06-20T00:00:00Z',
        forecastFinishDate: '2026-06-20T00:00:00Z',
        delayDays: 0,
        ...overrides,
    }
}

export function makePlanningReport(overrides: Partial<ReportSprintsDto> = {}): ReportSprintsDto {
    return {
        createdAt: '2026-05-20T10:00:00Z',
        sprint: { id: 's3', name: 'Sprint 3' },
        project: { id: 'p1', name: 'Sklep' },
        recommendedMinHours: 30,
        recommendedMaxHours: 40,
        averageSprintHours: 35,
        plannedHours: 36,
        plannedCount: 5,
        overloadHours: 0,
        status: 'OK',
        pastSprints: [
            { id: 's2', name: 'Sprint 2', totalHours: 40 },
            { id: 's1', name: 'Sprint 1', totalHours: 30 },
        ],
        ...overrides,
    }
}
