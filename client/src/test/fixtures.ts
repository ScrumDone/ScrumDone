import type { PagedResult } from '../types/api'
import type { Assignment, AssignmentPriority, AssignmentStatus } from '../types/assignment'
import type { MessageDto } from '../types/message'
import type { ProjectDetail, ProjectListItem } from '../types/project'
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
