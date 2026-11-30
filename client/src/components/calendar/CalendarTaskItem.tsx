import React from 'react'
import { useNavigate } from 'react-router-dom'
import type { TaskColor } from '../../types/calendar'
import { getCalendarTaskAccentStyle } from '../../utils/color'

interface CalendarTaskItemProps {
    id: string
    title: string
    colorVariant: TaskColor
    priorityHexColor?: string | null | undefined
    projectHexColor?: string | null | undefined
}

const colorVariantMap: Record<TaskColor, { dot: string; border: string; bg: string }> = {
    red: {
        dot: 'bg-scrumdone-red-500',
        border: 'border-l-scrumdone-red-500',
        bg: 'bg-red-50',
    },
    yellow: {
        dot: 'bg-scrumdone-yellow-500',
        border: 'border-l-scrumdone-yellow-500',
        bg: 'bg-yellow-50',
    },
    green: {
        dot: 'bg-scrumdone-green-500',
        border: 'border-l-scrumdone-green-500',
        bg: 'bg-green-50',
    },
    orange: {
        dot: 'bg-scrumdone-orange',
        border: 'border-l-scrumdone-orange',
        bg: 'bg-orange-50',
    },
    blue: {
        dot: 'bg-scrumdone-blue-main',
        border: 'border-l-scrumdone-blue-main',
        bg: 'bg-blue-50',
    },
}

const CalendarTaskItem: React.FC<CalendarTaskItemProps> = ({ id, title, colorVariant, priorityHexColor, projectHexColor }) => {
    const colors = colorVariantMap[colorVariant]
    const navigate = useNavigate()
    const accentStyles = getCalendarTaskAccentStyle(projectHexColor, priorityHexColor)

    const handleClick = () => {
        navigate(`/task/${id}`)
    }

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={handleClick}
            onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    handleClick()
                }
            }}
            className={`group flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border-l-[3px] px-2 py-2 transition-colors hover:opacity-90 ${colors.border} ${colors.bg}`}
            style={accentStyles}
        >
            <span
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${colors.dot}`}
                style={priorityHexColor ? { backgroundColor: priorityHexColor } : undefined}
            />
            <p title={title} className="min-w-0 flex-1 truncate font-segoe-ui text-[12px] leading-4 font-medium text-slate-700 antialiased transition-colors group-hover:text-scrumdone-blue-main">
                {title}
            </p>
        </div>
    )
}

export default CalendarTaskItem
