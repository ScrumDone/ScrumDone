import React, { useEffect, useRef, useState } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import type { ProjectListItem } from '../../types/project'

interface ReportProjectMultiSelectProps {
    id: string
    projects: ProjectListItem[]
    selectedIds: string[]
    onChange: (projectIds: string[]) => void
    isLoading: boolean
    isError: boolean
    className: string
}

const ACTION_CLASS =
    'cursor-pointer text-[13px] text-sky-700 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline'

/** Rozwijana lista projektów, na której można zaznaczyć kilka pozycji. */
const ReportProjectMultiSelect: React.FC<ReportProjectMultiSelectProps> = ({
    id,
    projects,
    selectedIds,
    onChange,
    isLoading,
    isError,
    className,
}) => {
    const [isOpen, setIsOpen] = useState(false)
    const containerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!isOpen) return

        const handleClickOutside = (event: MouseEvent) => {
            if (!containerRef.current?.contains(event.target as Node)) setIsOpen(false)
        }
        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setIsOpen(false)
        }

        document.addEventListener('mousedown', handleClickOutside)
        document.addEventListener('keydown', handleEscape)
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
            document.removeEventListener('keydown', handleEscape)
        }
    }, [isOpen])

    const getLabel = () => {
        if (isLoading) return 'Ładowanie projektów...'
        if (isError) return 'Nie udało się wczytać projektów'
        if (projects.length === 0) return 'Brak projektów'
        if (selectedIds.length === 0) return 'Nie wybrano projektu'
        if (selectedIds.length === projects.length) return `Wszystkie projekty (${projects.length})`
        if (selectedIds.length === 1) return projects.find((project) => project.id === selectedIds[0])?.name
        return `Wybrano ${selectedIds.length} z ${projects.length}`
    }

    const toggle = (projectId: string) =>
        onChange(
            selectedIds.includes(projectId)
                ? selectedIds.filter((selectedId) => selectedId !== projectId)
                : [...selectedIds, projectId],
        )

    return (
        <div ref={containerRef} className="relative">
            <button
                id={id}
                type="button"
                aria-expanded={isOpen}
                aria-describedby={`${id}-value`}
                disabled={projects.length === 0}
                onClick={() => setIsOpen((open) => !open)}
                className={`${className} flex items-center justify-between gap-2 text-left`}
            >
                <span id={`${id}-value`} className="truncate">{getLabel()}</span>
                <ChevronDownIcon
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                />
            </button>

            {isOpen && (
                <div className="absolute inset-x-0 top-full z-10 mt-1 rounded-[10px] border border-slate-200 bg-white font-segoe-ui shadow-lg">
                    <div className="flex justify-between gap-3 border-b border-slate-100 px-3 py-2">
                        <button
                            type="button"
                            disabled={selectedIds.length === projects.length}
                            onClick={() => onChange(projects.map((project) => project.id))}
                            className={ACTION_CLASS}
                        >
                            Zaznacz wszystkie
                        </button>
                        <button
                            type="button"
                            disabled={selectedIds.length === 0}
                            onClick={() => onChange([])}
                            className={ACTION_CLASS}
                        >
                            Odznacz wszystkie
                        </button>
                    </div>
                    <ul className="max-h-60 overflow-y-auto py-1">
                        {projects.map((project) => (
                            <li key={project.id}>
                                <label className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-sm leading-5 text-slate-800 hover:bg-slate-50">
                                    <input
                                        type="checkbox"
                                        checked={selectedIds.includes(project.id)}
                                        onChange={() => toggle(project.id)}
                                        className="h-4 w-4 shrink-0 cursor-pointer accent-scrumdone-blue-main"
                                    />
                                    <span className="min-w-0 wrap-break-word">{project.name}</span>
                                </label>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    )
}

export default ReportProjectMultiSelect
