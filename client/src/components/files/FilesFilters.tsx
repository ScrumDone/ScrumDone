import React, { useEffect, useMemo, useState } from 'react'
import { MagnifyingGlassIcon, ChevronDownIcon } from '@heroicons/react/24/outline'
import FileLabelChip from './FileLabelChip'
import { hexToRgba } from '../../utils/color'
import { normalizeHexColor } from '../../utils/labelDisplay'
import type { FileLabelDto } from '../../types/file'

const labelTint = (hexColor: string, alpha: number) => hexToRgba(normalizeHexColor(hexColor).replace('#', ''), alpha)

export type FileType =
    | 'PDF'
    | 'Word'
    | 'Excel'
    | 'PowerPoint'
    | 'Obrazy (PNG)'
    | 'Obrazy (JPG)'
    | 'SVG'
    | 'Archiwa'
    | 'Inne'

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
}

interface SelectFilterProps {
    labelAll: string
    options: string[]
    selected: string
    onSelect: (value: string) => void
}

interface LabelSelectFilterProps {
    labelAll: string
    options: FileLabelDto[]
    selected: string
    onSelect: (value: string) => void
}

interface FilesFiltersProps {
    files: FileItem[]
    labelOptions?: FileLabelDto[]
    hideProjectFilter?: boolean
    /** Wybrana etykieta idzie też do API, żeby filtr objął pliki, których jeszcze nie wczytano. */
    onLabelChange?: (labelId: string | null) => void
    onFilteredFilesChange: (files: FileItem[]) => void
}

const normalize = (text: string): string => text.toLocaleLowerCase('pl-PL')

const SelectFilter: React.FC<SelectFilterProps> = ({ labelAll, options, selected, onSelect }) => {
    const [isOpen, setIsOpen] = useState(false)

    const handleSelect = (value: string) => {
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
                        {selected || labelAll}
                    </span>
                    <ChevronDownIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                </span>
            </button>

            {isOpen ? (
                <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                    <button
                        type="button"
                        onClick={() => handleSelect('')}
                        className="flex min-h-10 w-full items-start justify-between gap-2 rounded-md bg-[#F3F4F6] px-3 py-2 text-left font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-medium text-[#0A0A0A] transition hover:bg-slate-200"
                    >
                        <span className="min-w-0 flex-1 whitespace-normal break-words">{labelAll}</span>
                        {selected === '' ? <span className="text-sm text-slate-500">✓</span> : null}
                    </button>
                    {options.map((option) => (
                        <button
                            key={option}
                            type="button"
                            onClick={() => handleSelect(option)}
                            className="mt-1 flex min-h-10 w-full items-start justify-between gap-2 rounded-md px-3 py-2 text-left font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-medium text-[#0A0A0A] transition hover:bg-slate-100"
                        >
                            <span className="min-w-0 flex-1 whitespace-normal break-words">{option}</span>
                            {selected === option ? (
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
    const selectedLabel = options.find((option) => option.name === selected) ?? null

    const handleSelect = (value: string) => {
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
                        onClick={() => handleSelect('')}
                        className="flex min-h-10 w-full items-start justify-between gap-2 rounded-md bg-[#F3F4F6] px-3 py-2 text-left font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-medium text-[#0A0A0A] transition hover:bg-slate-200"
                    >
                        <span className="min-w-0 flex-1 whitespace-normal break-words">{labelAll}</span>
                        {selected === '' ? <span className="text-sm text-slate-500">✓</span> : null}
                    </button>
                    {options.map((option) => {
                        const isSelected = selected === option.name
                        return (
                            <button
                                key={option.id || option.name}
                                type="button"
                                onClick={() => handleSelect(option.name)}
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

const FilesFilters: React.FC<FilesFiltersProps> = ({
    files,
    labelOptions,
    hideProjectFilter = false,
    onLabelChange,
    onFilteredFilesChange,
}) => {
    const [searchValue, setSearchValue] = useState('')
    const [selectedProject, setSelectedProject] = useState('')
    const [selectedType, setSelectedType] = useState('')
    const [selectedLabel, setSelectedLabel] = useState('')

    const projects = useMemo(
        () => Array.from(new Set(files.map((file) => file.project ?? 'Bez projektu'))).sort((a, b) =>
            a.localeCompare(b, 'pl-PL'),
        ),
        [files],
    )

    const fileTypes = useMemo(
        () => Array.from(new Set(files.map((file) => file.type))).sort((a, b) => a.localeCompare(b, 'pl-PL')),
        [files],
    )

    const labels = useMemo(() => {
        const byName = new Map<string, FileLabelDto>()
        for (const label of labelOptions ?? []) {
            byName.set(label.name, label)
        }
        for (const file of files) {
            for (const label of file.labels) {
                if (!byName.has(label.name)) byName.set(label.name, label)
            }
        }
        return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name, 'pl-PL'))
    }, [files, labelOptions])

    const filteredFiles = useMemo(() => {
        const normalizedSearch = normalize(searchValue.trim())

        return files.filter((file) => {
            const projectName = file.project ?? 'Bez projektu'
            const matchesSearch =
                normalizedSearch.length === 0 ||
                normalize(file.name).includes(normalizedSearch) ||
                normalize(file.description ?? '').includes(normalizedSearch)
            const matchesProject =
                hideProjectFilter || selectedProject.length === 0 || projectName === selectedProject
            const matchesType = selectedType.length === 0 || file.type === selectedType
            const matchesLabel =
                selectedLabel.length === 0 || file.labels.some((label) => label.name === selectedLabel)

            return matchesSearch && matchesProject && matchesType && matchesLabel
        })
    }, [files, hideProjectFilter, searchValue, selectedProject, selectedType, selectedLabel])

    useEffect(() => {
        onFilteredFilesChange(filteredFiles)
    }, [filteredFiles, onFilteredFilesChange])

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-col gap-4 xl:flex-row">
                <div className="relative flex-2">
                    <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                        value={searchValue}
                        onChange={(event) => setSearchValue(event.target.value)}
                        placeholder="Szukaj plików..."
                        className="h-9 w-full rounded-lg border border-transparent bg-[#F3F5F5] py-1 pl-9 pr-3 font-segoe-ui text-sm leading-5 tracking-[-0.15px] font-regular text-[#0A0A0A] outline-none placeholder:text-slate-500 focus:border-2 focus:border-slate-300"
                    />
                </div>

                {hideProjectFilter ? null : (
                    <SelectFilter
                        labelAll="Wszystkie projekty"
                        options={projects}
                        selected={selectedProject}
                        onSelect={setSelectedProject}
                    />
                )}

                <SelectFilter
                    labelAll="Wszystkie typy"
                    options={fileTypes}
                    selected={selectedType}
                    onSelect={setSelectedType}
                />

                <LabelSelectFilter
                    labelAll="Wszystkie etykiety"
                    options={labels}
                    selected={selectedLabel}
                    onSelect={(name) => {
                        setSelectedLabel(name)
                        onLabelChange?.(labels.find((label) => label.name === name)?.id ?? null)
                    }}
                />
            </div>
        </section>
    )
}

export default FilesFilters
