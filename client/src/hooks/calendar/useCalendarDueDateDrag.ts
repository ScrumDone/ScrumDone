import { useState } from 'react'
import { MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent } from '@dnd-kit/core'
import { useUpdateAssignmentDueDate } from '../assignments/useAssignments'
import type { Assignment } from '../../types/assignment'
import type { CalendarTask } from '../../types/calendar'

type OptimisticDueDates = Record<string, string | null>

// Klucz celu dla sekcji "bez terminu" (dni mają klucze 'yyyy-MM-dd')
export const NO_DEADLINE_DROP_KEY = 'calendar-no-deadline'

// Podmienia dueDate na wartość ustawioną przeciągnięciem, zanim serwer ją potwierdzi
export const applyOptimisticDueDate = (assignment: Assignment, optimisticDueDates: OptimisticDueDates): Assignment =>
    Object.prototype.hasOwnProperty.call(optimisticDueDates, assignment.id)
        ? { ...assignment, dueDate: optimisticDueDates[assignment.id] ?? null }
        : assignment

// Czy upuszczenie czegokolwiek zmieni - false dla dnia, w którym zadanie już jest, i dla "bez terminu"
// przy zadaniu, które terminu nie ma. Wspólne dla podświetlenia (dragOver) i zapisu (dragEnd).
const isRealMove = (
    dropTarget: { dueDate: string | null },
    activeAssignmentId: string,
    calendarTasks: CalendarTask[],
    noDeadlineTasks: { id: string }[],
) => {
    if (dropTarget.dueDate === null) {
        return !noDeadlineTasks.some((task) => task.id === activeAssignmentId)
    }

    return calendarTasks.find((task) => task.id === activeAssignmentId)?.date !== dropTarget.dueDate
}

const getDropDueDate = (over: DragEndEvent['over']) => {
    const type = over?.data.current?.['type']
    const date = over?.data.current?.['date']

    if (type === 'calendar-day' && typeof date === 'string') {
        return { dueDate: date }
    }

    if (type === 'calendar-no-deadline') {
        return { dueDate: null }
    }

    return null
}

// Przeciąganie zadań między dniami kalendarza i sekcją "bez deadline" - wspólne dla obu kalendarzy
export function useCalendarDueDateDrag() {
    const [activeId, setActiveId] = useState<string | null>(null)
    // Dzień albo NO_DEADLINE_DROP_KEY, do którego trafi zadanie po puszczeniu (null = nic się nie zmieni)
    const [dropTargetKey, setDropTargetKey] = useState<string | null>(null)
    const [optimisticDueDates, setOptimisticDueDates] = useState<OptimisticDueDates>({})
    // Myszą przeciąganie startuje po 8 px; palcem po przytrzymaniu 250 ms, więc zwykły gest przewija stronę
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    )
    const { mutate: updateDueDate } = useUpdateAssignmentDueDate()

    const handleDragStart = ({ active }: DragStartEvent) => {
        setActiveId(String(active.id))
        setDropTargetKey(null)
    }

    const handleDragCancel = () => {
        setActiveId(null)
        setDropTargetKey(null)
    }

    const handleDragOver = (
        { active, over }: DragOverEvent,
        calendarTasks: CalendarTask[],
        noDeadlineTasks: { id: string }[],
    ) => {
        const dropTarget = getDropDueDate(over)

        if (!dropTarget || !isRealMove(dropTarget, String(active.id), calendarTasks, noDeadlineTasks)) {
            setDropTargetKey(null)
            return
        }

        setDropTargetKey(dropTarget.dueDate ?? NO_DEADLINE_DROP_KEY)
    }

    const handleDragEnd = (
        { active, over }: DragEndEvent,
        calendarTasks: CalendarTask[],
        noDeadlineTasks: { id: string }[],
    ) => {
        setActiveId(null)
        setDropTargetKey(null)

        const dropTarget = getDropDueDate(over)
        if (!dropTarget) return

        const activeAssignmentId = String(active.id)
        if (!isRealMove(dropTarget, activeAssignmentId, calendarTasks, noDeadlineTasks)) return

        setOptimisticDueDates((current) => ({
            ...current,
            [activeAssignmentId]: dropTarget.dueDate,
        }))

        updateDueDate(
            { id: activeAssignmentId, dueDate: dropTarget.dueDate },
            {
                onError: () => {
                    setOptimisticDueDates((current) => {
                        const next = { ...current }
                        delete next[activeAssignmentId]
                        return next
                    })
                },
            },
        )
    }

    return {
        sensors,
        activeId,
        dropTargetKey,
        optimisticDueDates,
        handleDragStart,
        handleDragOver,
        handleDragEnd,
        handleDragCancel,
    }
}
