import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
    ChevronLeftIcon,
    ChevronRightIcon,
    ChevronDownIcon,
    CheckIcon,
} from '@heroicons/react/24/outline'
import { format, addWeeks, subWeeks, addMonths, subMonths, addDays, isSameMonth } from 'date-fns'
import { pl } from 'date-fns/locale' 
import SideBar from '../../components/layout/SideBar'
import TopBar from '../../components/layout/TopBar'
import WeekCalendar from '../../components/calendar/WeekCalendar'
import MonthCalendar from '../../components/calendar/MonthCalendar'
import CalendarFilters from '../../components/calendar/CalendarFilters'
import CalendarNoDeadlineTasks from '../../components/calendar/CalendarNoDeadlineTasks'
import CalendarNoDeadlineDrawer from '../../components/calendar/CalendarNoDeadlineDrawer'
import CalendarDayList from '../../components/calendar/CalendarDayList'
import CalendarDragOverlay from '../../components/calendar/CalendarDragOverlay'
import { CalendarDragProvider } from '../../components/calendar/CalendarDragContext'
import CalendarDayTasksModal from '../../components/calendar/CalendarDayTasksModal'
import { useProjects } from '../../hooks/projects/useProjects'
import { useAssignmentPriorities } from '../../hooks/assignments/useAssignmentPriorities'
import { useAssignments } from '../../hooks/assignments/useAssignments'
import { useCalendarAssignments } from '../../hooks/calendar/useCalendarAssignments'
import { applyOptimisticDueDate, useCalendarDueDateDrag } from '../../hooks/calendar/useCalendarDueDateDrag'
import { useCurrentUser } from '../../hooks/users/useCurrentUser'
import { DESKTOP_CALENDAR_QUERY, useMediaQuery } from '../../hooks/utils/useMediaQuery'
import { assignmentToCalendarTask, assignmentToNoDeadlineTask } from '../../lib/assignmentMappers'
import type { CalendarView } from '../../lib/calendarRange'
import type { CalendarMode, CalendarTask } from '../../types/calendar'
import { DndContext } from '@dnd-kit/core'
import { formatCount, PLURALS } from '../../utils/plural'

const modeOptions: CalendarMode[] = ['Personal', 'Team']
const monthNames = ['Styczeń', 'Luty', 'Marzec', 'Kwiecień', 'Maj', 'Czerwiec', 'Lipiec', 'Sierpień', 'Wrzesień', 'Październik', 'Listopad', 'Grudzień']

const CalendarPage: React.FC = () => {
    const [currentDate, setCurrentDate] = useState(new Date())
    const [viewMode, setViewMode] = useState<CalendarView>('week')

    const { data: projectsResponse } = useProjects({ limit: 100 })
    const { data: priorities = [] } = useAssignmentPriorities()

    const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([])
    const [selectedPriorityIds, setSelectedPriorityIds] = useState<string[]>([])
    const [selectedMode, setSelectedMode] = useState<CalendarMode>('Personal')
    const hasInitializedProjectsRef = useRef(false)
    const hasInitializedPrioritiesRef = useRef(false)

    const { currentUserId } = useCurrentUser()
    // Na telefonie zamiast siatki lista dni, a panel bez terminu jako szuflada
    const isDesktop = useMediaQuery(DESKTOP_CALENDAR_QUERY)

    const projects = useMemo(() => projectsResponse?.items ?? [], [projectsResponse?.items])
    // Lista zadań nie zwraca koloru projektu – dobieramy go po projectId
    const projectColorById = useMemo(
        () => new Map(projects.map((project) => [project.id, project.hexColor])),
        [projects],
    )
    const hasEmptyFilter = selectedProjectIds.length === 0 || selectedPriorityIds.length === 0
    // Personal bez currentUserId = jeszcze ładujemy /users/current — nie fetchuj „wszystkich” zadań
    const canFetchAssignments =
        !hasEmptyFilter && (selectedMode !== 'Personal' || Boolean(currentUserId))
    const {
        sensors,
        activeId,
        dropTargetKey,
        optimisticDueDates,
        handleDragStart,
        handleDragOver,
        handleDragEnd,
        handleDragCancel,
    } = useCalendarDueDateDrag()

    const assignmentFilters = useMemo(() => ({
        ProjectIds: selectedProjectIds,
        PriorityIds: selectedPriorityIds,
        ...(selectedMode === 'Personal' && currentUserId ? { AssigneeIds: [currentUserId] } : {}),
    }), [selectedProjectIds, selectedPriorityIds, selectedMode, currentUserId])

    const { data: calendarAssignments, dayTotals, range } = useCalendarAssignments(
        viewMode,
        currentDate,
        assignmentFilters,
        canFetchAssignments,
    )
    // Dzień otwarty w oknie "+N więcej"
    const [moreTasksDayKey, setMoreTasksDayKey] = useState<string | null>(null)
    const startDate = range.start
    const endDate = addDays(range.start, 6)

    const { data: noDeadlineAssignments } = useAssignments(
        { ...assignmentFilters, Limit: 100 },
        canFetchAssignments,
    )
    const calendarTasks: CalendarTask[] = useMemo(() => {
        if (hasEmptyFilter) return []

        return calendarAssignments
            ?.map((assignment) => applyOptimisticDueDate(assignment, optimisticDueDates))
            .filter((assignment) => (
                assignment.dueDate !== null
                && selectedProjectIds.includes(assignment.projectId)
                && Boolean(assignment.priority?.id && selectedPriorityIds.includes(assignment.priority.id))
            ))
            .map((assignment) => assignmentToCalendarTask(assignment, projectColorById.get(assignment.projectId)))
            ?? []
    }, [
        calendarAssignments,
        projectColorById,
        hasEmptyFilter,
        selectedProjectIds,
        selectedPriorityIds,
        optimisticDueDates,
    ])
    const noDeadlineTasks = useMemo(() => {
        if (hasEmptyFilter) return []

        return noDeadlineAssignments?.items
            .filter((assignment) => {
                const { dueDate } = applyOptimisticDueDate(assignment, optimisticDueDates)

                return dueDate === null
                    && selectedProjectIds.includes(assignment.projectId)
                    && Boolean(assignment.priority?.id && selectedPriorityIds.includes(assignment.priority.id))
            })
            .map((assignment) => assignmentToNoDeadlineTask(assignment, projectColorById.get(assignment.projectId)))
            ?? []
    }, [
        hasEmptyFilter,
        projectColorById,
        noDeadlineAssignments?.items,
        selectedProjectIds,
        selectedPriorityIds,
        optimisticDueDates,
    ])

    const toggleProject = (id: string) => {
        setSelectedProjectIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        )
    }

    const togglePriority = (id: string) => {
        setSelectedPriorityIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        )
    }

    // Domyślne zaznaczenie projektów po ich pobraniu
    useEffect(() => {
        if (!hasInitializedProjectsRef.current && projects.length > 0) {
            setSelectedProjectIds(projects.map(p => p.id))
            hasInitializedProjectsRef.current = true
        }
    }, [projects])

    // Domyślne zaznaczenie priorytetów po ich pobraniu
    useEffect(() => {
        if (!hasInitializedPrioritiesRef.current && priorities.length > 0) {
            setSelectedPriorityIds(priorities.map(p => p.id))
            hasInitializedPrioritiesRef.current = true
        }
    }, [priorities])

    const handlePrevWeek = () => setCurrentDate(subWeeks(currentDate, 1))
    const handleNextWeek = () => setCurrentDate(addWeeks(currentDate, 1))
    const handlePrevMonth = () => setCurrentDate(subMonths(currentDate, 1))
    const handleNextMonth = () => setCurrentDate(addMonths(currentDate, 1))

    const dateRangeText = viewMode === 'week' 
        ? `${format(startDate, 'd MMMM', { locale: pl })} - ${format(endDate, 'd MMMM yyyy', { locale: pl })}`
        : `${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`

    const [isModeDropdownOpen, setIsModeDropdownOpen] = useState(false)
    const modeDropdownRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (!modeDropdownRef.current) return
            if (!modeDropdownRef.current.contains(event.target as Node)) {
                setIsModeDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    return (
        <div className="min-h-screen w-full bg-[#F9FAFB]">
            <SideBar />
            <TopBar />

            <main className="pt-(--app-header-h) lg:ml-64">
                <DndContext
                    sensors={sensors}
                    onDragStart={handleDragStart}
                    onDragOver={(event) => handleDragOver(event, calendarTasks, noDeadlineTasks)}
                    onDragEnd={(event) => handleDragEnd(event, calendarTasks, noDeadlineTasks)}
                    onDragCancel={handleDragCancel}
                >
                <CalendarDragProvider activeId={activeId} dropTargetKey={dropTargetKey} calendarTasks={calendarTasks} noDeadlineTasks={noDeadlineTasks}>
                <div className="mx-auto flex min-h-[calc(100vh-4.5rem)] max-w-350 flex-col px-4 pt-6 pb-24 sm:px-8 md:pb-6">
                    <div className="flex flex-1 flex-col items-stretch gap-6 md:flex-row md:gap-3">
                        <div className="min-w-0 flex flex-1 flex-col">
                            <div className="mb-6">
                                <h1 className="font-segoe-ui text-[24px] leading-8 font-normal text-slate-900 antialiased">Kalendarz</h1>
                            <div className="mt-4 grid items-center gap-4 sm:grid-cols-[1fr_auto_1fr]">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={viewMode === 'week' ? handlePrevWeek : handlePrevMonth}
                                            className="rounded-lg border border-slate-200 p-2 text-slate-900 hover:bg-white transition-colors"
                                            aria-label={viewMode === 'week' ? "Poprzedni tydzień" : "Poprzedni miesiąc"}
                                        >
                                            <ChevronLeftIcon className="h-2.5 w-2.5" />
                                        </button>

                                        <p className="font-segoe-ui text-[14px] leading-5 font-normal text-slate-900 antialiased min-w-0 text-center capitalize-first sm:min-w-[200px]">
                                            {dateRangeText}
                                        </p>

                                        <button
                                            type="button"
                                            onClick={viewMode === 'week' ? handleNextWeek : handleNextMonth}
                                            className="rounded-lg border border-slate-200 p-2 text-slate-900 hover:bg-white transition-colors"
                                            aria-label={viewMode === 'week' ? "Następny tydzień" : "Następny miesiąc"}
                                        >
                                            <ChevronRightIcon className="h-2.5 w-2.5" />
                                        </button>
                                    </div>
                                </div>

                                <p className="justify-self-center rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-segoe-ui text-sm font-medium text-scrumdone-red-600">
                                    {formatCount(noDeadlineTasks.length, PLURALS.tasks)} bez terminu
                                </p>

                                <div className="flex flex-wrap items-center justify-self-end gap-4">
                                    <div className="flex items-center rounded-[10px] bg-[#F3F3F5] p-1">
                                        <button 
                                            onClick={() => setViewMode('week')}
                                            className={`rounded-lg px-3 py-1.5 font-segoe-ui text-[14px] leading-5 text-slate-900 antialiased transition-colors ${viewMode === 'week' ? 'bg-[#ECEEF2]' : 'hover:bg-[#ECEEF2]'}`}>
                                            Tydzień
                                        </button>
                                        <button 
                                            onClick={() => setViewMode('month')}
                                            className={`rounded-lg px-3 py-1.5 font-segoe-ui text-[14px] leading-5 text-slate-900 antialiased transition-colors ${viewMode === 'month' ? 'bg-[#ECEEF2]' : 'hover:bg-[#ECEEF2]'}`}>
                                            Miesiąc
                                        </button>
                                    </div>

                                    <div className="relative" ref={modeDropdownRef}>
                                        <button
                                            type="button"
                                            className="flex items-center rounded-lg bg-[#F3F3F5] px-3 py-2 font-segoe-ui text-[14px] leading-5 text-slate-900 antialiased transition-colors hover:bg-[#ECEEF2]"
                                            onClick={() => setIsModeDropdownOpen((prev) => !prev)}
                                        >
                                            <span>{selectedMode}</span>
                                            <ChevronDownIcon className="ml-14 h-3.5 w-3.5" />
                                        </button>

                                        {isModeDropdownOpen && (
                                            <div className="absolute left-0 z-20 mt-2 w-48 rounded-lg shadow-md bg-white p-1">
                                                {modeOptions.map((mode) => {
                                                    const isSelected = mode === selectedMode
                                                    return (
                                                        <button
                                                            key={mode}
                                                            type="button"
                                                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-segoe-ui text-[14px] leading-5 text-slate-900 antialiased ${isSelected ? 'bg-[#ECEEF2]' : 'hover:bg-slate-50'}`}
                                                            onClick={() => {
                                                                setSelectedMode(mode)
                                                                setIsModeDropdownOpen(false)
                                                            }}
                                                        >
                                                            <span>{mode}</span>
                                                            {isSelected && <CheckIcon className="h-5 w-5 text-slate-500" />}
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                            </div>

                            <div className="flex flex-1 flex-col gap-6">
                                {!isDesktop ? (
                                    <CalendarDayList
                                        days={viewMode === 'week' ? range.days : range.days.filter((day) => isSameMonth(day, currentDate))}
                                        tasks={calendarTasks}
                                        dayTotals={dayTotals}
                                        onShowMore={setMoreTasksDayKey}
                                        hideEmptyDays={viewMode === 'month'}
                                    />
                                ) : (
                                    <div className={viewMode === 'week' ? "h-[calc(100vh-22rem)] min-h-96" : "w-full"}>
                                        {viewMode === 'week' ? (
                                            <WeekCalendar
                                                startDate={startDate}
                                                tasks={calendarTasks}
                                                dayTotals={dayTotals}
                                                onShowMore={setMoreTasksDayKey}
                                            />
                                        ) : (
                                            <MonthCalendar
                                                currentDate={currentDate}
                                                tasks={calendarTasks}
                                                dayTotals={dayTotals}
                                                onShowMore={setMoreTasksDayKey}
                                            />
                                        )}
                                    </div>
                                )}
                                {isDesktop ? <CalendarNoDeadlineTasks tasks={noDeadlineTasks} draggable droppable /> : null}
                            </div>
                        </div>
                        <CalendarFilters
                            mode={selectedMode}
                            projects={projects}
                            priorities={priorities}
                            people={[]}
                            selectedProjectIds={selectedProjectIds}
                            onToggleProject={toggleProject}
                            selectedPriorityIds={selectedPriorityIds}
                            onTogglePriority={togglePriority}
                        />
                    </div>
                </div>
                {!isDesktop ? <CalendarNoDeadlineDrawer tasks={noDeadlineTasks} /> : null}
                <CalendarDragOverlay activeId={activeId} calendarTasks={calendarTasks} noDeadlineTasks={noDeadlineTasks} />
                </CalendarDragProvider>
                </DndContext>
                <CalendarDayTasksModal
                    dayKey={moreTasksDayKey}
                    filters={assignmentFilters}
                    onClose={() => setMoreTasksDayKey(null)}
                />
            </main>
        </div>
    )
}

export default CalendarPage
