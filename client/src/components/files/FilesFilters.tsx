import React, { useState } from 'react'
import { MagnifyingGlassIcon, ChevronDownIcon } from '@heroicons/react/24/outline'
import FileLabelChip from './FileLabelChip'
import { hexToRgba } from '../../utils/color'
import { normalizeHexColor } from '../../utils/labelDisplay'
import { FILE_TYPES, type FileType } from '../../constants/files'
import type { FileFilters } from '../../hooks/files/useFiles'
import type { FileLabelDto } from '../../types/file'

const labelTint = (hexColor: string, alpha: number) => hexToRgba(normalizeHexColor(hexColor).replace('#', ''), alpha)

export interface FileItem {
    id: string
    name: string
    project: string | null
    type: FileType
    tags?: string[]
    description?: string
    author?: string
    date?: string
    size?: string
    url?: string
    authorId: string
    projectId: string | null
    sizeBytes: number
    createdAt: string
    isPublic: boolean
    labels: FileLabelDto[]
    canManage: boolean
}

interface SelectOption {
    value: string
    label: string
}

interface SelectFilterProps {
    labelAll: string
    options: SelectOption[]
    selected: string | null
    onSelect: (value: string | null) => void
}

interface LabelSelectFilterProps {
    labelAll: string
    options: FileLabelDto[]
    selected: string | null
    onSelect: (labelId: string | null) => void
}

interface FilesFiltersProps {
    filters: FileFilters
    onChange: (filters: FileFilters) => void
    labels: FileLabelDto[]
    /** Bez listy projektów nie ma filtra projektu (repozytorium jednego projektu). */
    projects?: { id: string; name: string }[]
}

const TYPE_OPTIONS: SelectOption[] = FILE_TYPES.map((type) => ({ value: type, label: type }))

const SelectFilter: React.FC<SelectFilterProps> = ({ labelAll, options, selected, onSelect }) => {
    const [isOpen, setIsOpen] = useState(false)

    const handleSelect = (value: string | null) => {
        onSelect(value)
        setIsOpen(false)
    }

    return (
        <div className="relative flex-1">
            <button
                type="button"
                onClick={() => setIsOpen((prev) => !prev)}
                className="min-h-9 w-full rounded-lg bg-[#F3F4F6] px-3 py-2 text-left transition hover:border-slate-300"
            >
                <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 flex-1 whitespace-normal break-words font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-medium text-[#0A0A0A]">
                        {options.find((option) => option.value === selected)?.label ?? labelAll}
                    </span>
                    <ChevronDownIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                </span>
            </button>

            {isOpen ? (
                <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                    <button
                        type="button"
                        onClick={() => handleSelect(null)}
                        className="flex min-h-10 w-full items-start justify-between gap-2 rounded-md bg-[#F3F4F6] px-3 py-2 text-left font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-medium text-[#0A0A0A] transition hover:bg-slate-200"
                    >
                        <span className="min-w-0 flex-1 whitespace-normal break-words">{labelAll}</span>
                        {selected === null ? <span className="text-sm text-slate-500">✓</span> : null}
                    </button>
                    {options.map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => handleSelect(option.value)}
                            className="mt-1 flex min-h-10 w-full items-start justify-between gap-2 rounded-md px-3 py-2 text-left font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-medium text-[#0A0A0A] transition hover:bg-slate-100"
                        >
                            <span className="min-w-0 flex-1 whitespace-normal break-words">{option.label}</span>
                            {selected === option.value ? (
                                <span className="text-sm text-slate-500">✓</span>
                            ) : null}
                        </button>
                    ))}
                </div>
            ) : null}
        </div>
    )
}

const LabelSelectFilter: React.FC<LabelSelectFilterProps> = ({ labelAll, options, selected, onSelect }) => {
    const [isOpen, setIsOpen] = useState(false)
    const selectedLabel = options.find((option) => option.id === selected) ?? null

    const handleSelect = (value: string | null) => {
        onSelect(value)
        setIsOpen(false)
    }

    return (
        <div className="relative flex-1">
            <button
                type="button"
                onClick={() => setIsOpen((prev) => !prev)}
                className="min-h-9 w-full rounded-lg px-3 py-2 text-left transition"
                style={
                    selectedLabel
                        ? {
                              backgroundColor: labelTint(selectedLabel.hexColor, 0.16) ?? '#F3F4F6',
                              boxShadow: `inset 0 0 0 1px ${labelTint(selectedLabel.hexColor, 0.45) ?? '#E2E8F0'}`,
                          }
                        : { backgroundColor: '#F3F4F6' }
                }
            >
                <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 flex-1">
                        {selectedLabel ? (
                            <FileLabelChip label={selectedLabel} />
                        ) : (
                            <span className="whitespace-normal break-words font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-medium text-[#0A0A0A]">
                                {labelAll}
                            </span>
                        )}
                    </span>
                    <ChevronDownIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                </span>
            </button>

            {isOpen ? (
                <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                    <button
                        type="button"
                        onClick={() => handleSelect(null)}
                        className="flex min-h-10 w-full items-start justify-between gap-2 rounded-md bg-[#F3F4F6] px-3 py-2 text-left font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-medium text-[#0A0A0A] transition hover:bg-slate-200"
                    >
                        <span className="min-w-0 flex-1 whitespace-normal break-words">{labelAll}</span>
                        {selected === null ? <span className="text-sm text-slate-500">✓</span> : null}
                    </button>
                    {options.map((option) => {
                        const isSelected = selected === option.id
                        return (
                            <button
                                key={option.id}
                                type="button"
                                onClick={() => handleSelect(option.id)}
                                className="mt-1 flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left transition hover:brightness-95"
                                style={{
                                    backgroundColor: labelTint(option.hexColor, isSelected ? 0.28 : 0.14) ?? '#F8FAFC',
                                }}
                            >
                                <span className="min-w-0 flex-1">
                                    <FileLabelChip label={option} selected={isSelected} />
                                </span>
                                {isSelected ? (
                                    <span className="text-sm font-semibold" style={{ color: option.hexColor }}>
                                        ✓
                                    </span>
                                ) : null}
                            </button>
                        )
                    })}
                </div>
            ) : null}
        </div>
    )
}

const FilesFilters: React.FC<FilesFiltersProps> = ({ filters, onChange, labels, projects }) => {
    return (
        <section className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-col gap-4 xl:flex-row">
                <div className="relative flex-2">
                    <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                        value={filters.search}
                        maxLength={200}
                        onChange={(event) => onChange({ ...filters, search: event.target.value })}
                        placeholder="Szukaj plików..."
                        className="h-9 w-full rounded-lg border border-transparent bg-[#F3F5F5] py-1 pl-9 pr-3 font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-regular text-[#0A0A0A] outline-none placeholder:text-slate-500 focus:border-2 focus:border-slate-300"
                    />
                </div>

                {projects ? (
                    <SelectFilter
                        labelAll="Wszystkie projekty"
                        options={projects.map(({ id, name }) => ({ value: id, label: name }))}
                        selected={filters.projectId}
                        onSelect={(projectId) => onChange({ ...filters, projectId })}
                    />
                ) : null}

                <SelectFilter
                    labelAll="Wszystkie typy"
                    options={TYPE_OPTIONS}
                    selected={filters.type}
                    onSelect={(type) => onChange({ ...filters, type: type as FileType | null })}
                />

                <LabelSelectFilter
                    labelAll="Wszystkie etykiety"
                    options={labels}
                    selected={filters.labelId}
                    onSelect={(labelId) => onChange({ ...filters, labelId })}
                />
            </div>
        </section>
    )
}

export default FilesFilters
