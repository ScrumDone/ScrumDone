import React from 'react'
import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import CalendarTaskItem from './CalendarTaskItem'
import { DRAG_FRAME_RING, DRAG_GHOST } from '../../lib/dndStyles'
import type { CalendarTask } from '../../types/calendar'

// Zadanie w siatce kalendarza, które można przeciągnąć na inny dzień
const DraggableCalendarTask: React.FC<{ task: CalendarTask }> = ({ task }) => {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
        id: task.id,
        data: { type: 'calendar-task' },
    })
    const style = {
        transform: transform ? CSS.Translate.toString(transform) : undefined,
    }

    if (isDragging) {
        return (
            <div ref={setNodeRef} className={`rounded-lg opacity-30 ${DRAG_FRAME_RING}`}>
                <CalendarTaskItem id={task.id} title={task.title} colorVariant={task.colorVariant} priorityHexColor={task.priorityHexColor} projectHexColor={task.projectHexColor} />
            </div>
        )
    }

    return (
        <div ref={setNodeRef} style={style} {...listeners} {...attributes} className="touch-manipulation">
            <CalendarTaskItem id={task.id} title={task.title} colorVariant={task.colorVariant} priorityHexColor={task.priorityHexColor} projectHexColor={task.projectHexColor} />
        </div>
    )
}

// Ghost - podgląd w dniu, w którym zadanie wyląduje po puszczeniu. Bez useDraggable (to samo id
// nadpisałoby w dnd-kit przeciągany węzeł); inert - nie da się go kliknąć ani na niego wejść Tabem.
export const CalendarTaskGhost: React.FC<{ task: CalendarTask }> = ({ task }) => (
    <div inert className={`rounded-lg ${DRAG_GHOST}`}>
        <CalendarTaskItem id={task.id} title={task.title} colorVariant={task.colorVariant} priorityHexColor={task.priorityHexColor} projectHexColor={task.projectHexColor} />
    </div>
)

// Zadania jednego dnia z ghostem wstawionym na pozycji, na której zadanie pojawi się po zapisie
export const CalendarDayTasks: React.FC<{
    tasks: CalendarTask[]
    ghost: CalendarTask | null
    ghostIndex: number
}> = ({ tasks, ghost, ghostIndex }) => (
    <>
        {tasks.map((task, index) => (
            <React.Fragment key={task.id}>
                {ghost && index === ghostIndex ? <CalendarTaskGhost task={ghost} /> : null}
                <DraggableCalendarTask task={task} />
            </React.Fragment>
        ))}
        {ghost && ghostIndex === tasks.length ? <CalendarTaskGhost task={ghost} /> : null}
    </>
)

export default DraggableCalendarTask
