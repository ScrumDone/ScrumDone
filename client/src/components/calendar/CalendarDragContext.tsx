import React, { useMemo } from 'react'
import type { CalendarTask } from '../../types/calendar'
import type { CalendarNoDeadlineTask } from './CalendarNoDeadlineTasks'
import {
    CalendarDragContext,
    calendarToNoDeadlineTask,
    noDeadlineToCalendarTask,
    type CalendarDragState,
} from '../../hooks/calendar/useCalendarDragTarget'

// Udostępnia komórkom kalendarza cel przeciągania i ghosta (logika w hooks/calendar/useCalendarDragTarget)
interface CalendarDragProviderProps {
    activeId: string | null
    dropTargetKey: string | null
    calendarTasks: CalendarTask[]
    noDeadlineTasks: CalendarNoDeadlineTask[]
    children: React.ReactNode
}

export const CalendarDragProvider: React.FC<CalendarDragProviderProps> = ({
    activeId,
    dropTargetKey,
    calendarTasks,
    noDeadlineTasks,
    children,
}) => {
    const value = useMemo((): CalendarDragState => {
        const calendarTask = activeId ? calendarTasks.find((task) => task.id === activeId) : undefined
        const noDeadlineTask = activeId ? noDeadlineTasks.find((task) => task.id === activeId) : undefined

        return {
            dropTargetKey,
            ghostTask: calendarTask ?? (noDeadlineTask ? noDeadlineToCalendarTask(noDeadlineTask) : null),
            ghostNoDeadlineTask: noDeadlineTask ?? (calendarTask ? calendarToNoDeadlineTask(calendarTask) : null),
        }
    }, [activeId, dropTargetKey, calendarTasks, noDeadlineTasks])

    return <CalendarDragContext.Provider value={value}>{children}</CalendarDragContext.Provider>
}

