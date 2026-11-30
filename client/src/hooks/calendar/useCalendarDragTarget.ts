import { createContext, useContext } from 'react'
import type { CalendarTask } from '../../types/calendar'
import type { CalendarNoDeadlineTask } from '../../components/calendar/CalendarNoDeadlineTasks'
import { NO_DEADLINE_DROP_KEY } from './useCalendarDueDateDrag'

// Stan przeciągania wspólny dla wszystkich widoków kalendarza (miesiąc, tydzień, lista dni, "bez terminu").
// Komórki same sprawdzają, czy są celem - nie trzeba przepychać propów przez każdy komponent.
export type CalendarDragState = {
    // Dzień ('yyyy-MM-dd') albo NO_DEADLINE_DROP_KEY; null nad miejscem źródłowym i poza kalendarzem
    dropTargetKey: string | null
    // Przeciągane zadanie w obu postaciach - ghost w dniu i ghost w sekcji "bez terminu"
    ghostTask: CalendarTask | null
    ghostNoDeadlineTask: CalendarNoDeadlineTask | null
}

export const CalendarDragContext = createContext<CalendarDragState>({
    dropTargetKey: null,
    ghostTask: null,
    ghostNoDeadlineTask: null,
})

export const noDeadlineToCalendarTask = (task: CalendarNoDeadlineTask): CalendarTask => ({
    id: task.id,
    title: task.title,
    colorVariant: task.accentColor,
    date: '',
    priorityHexColor: task.priorityHexColor,
    projectHexColor: task.projectHexColor,
    priorityOrder: task.priorityOrder,
})

export const calendarToNoDeadlineTask = (task: CalendarTask): CalendarNoDeadlineTask => ({
    id: task.id,
    title: task.title,
    assigneeInitials: task.assigneeInitials ?? '??',
    assigneeName: task.assigneeName ?? 'Unassigned',
    accentColor: task.colorVariant,
    dotColor: task.colorVariant,
    priorityHexColor: task.priorityHexColor ?? null,
    projectHexColor: task.projectHexColor ?? null,
    ...(task.priorityOrder !== undefined ? { priorityOrder: task.priorityOrder } : {}),
})

// Pozycja ghosta w liście: listy są sortowane jak w API (termin, potem priorytet malejąco),
// a w obrębie jednego dnia / sekcji "bez terminu" decyduje już tylko priorytet.
export const getGhostIndex = (tasks: { priorityOrder?: number | undefined }[], ghostPriorityOrder: number | undefined) => {
    const ghostOrder = ghostPriorityOrder ?? 0
    const index = tasks.findIndex((task) => (task.priorityOrder ?? 0) < ghostOrder)
    return index === -1 ? tasks.length : index
}

// Dla komórki dnia: czy jest celem i gdzie wstawić ghosta
export function useCalendarDayDrop(dayKey: string, dayTasks: CalendarTask[]) {
    const { dropTargetKey, ghostTask } = useContext(CalendarDragContext)
    const isDropTarget = dropTargetKey === dayKey
    const ghost = isDropTarget ? ghostTask : null

    return {
        isDropTarget,
        ghost,
        ghostIndex: ghost ? getGhostIndex(dayTasks, ghost.priorityOrder) : -1,
    }
}

// Dla sekcji / szuflady "bez terminu"
export function useNoDeadlineDrop() {
    const { dropTargetKey, ghostNoDeadlineTask } = useContext(CalendarDragContext)
    const isDropTarget = dropTargetKey === NO_DEADLINE_DROP_KEY

    return {
        isDropTarget,
        ghost: isDropTarget ? ghostNoDeadlineTask : null,
    }
}
