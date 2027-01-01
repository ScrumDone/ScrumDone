import React, { useEffect, useMemo, useState } from 'react'
import { MagnifyingGlassIcon, ChevronDownIcon } from '@heroicons/react/24/outline'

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
    labels: { id: string; name: string; hexColor: string }[]
}

interface SelectFilterProps {
    labelAll: string
    options: string[]
    selected: string
    onSelect: (value: string) => void
}

interface FilesFiltersProps {
    files: FileItem[]
    labelOptions?: string[]
    hideProjectFilter?: boolean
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

const FilesFilters: React.FC<FilesFiltersProps> = ({
    files,
    labelOptions,
    hideProjectFilter = false,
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
        const fromFiles = files.flatMap((file) => file.labels.map((label) => label.name))
        return Array.from(new Set([...(labelOptions ?? []), ...fromFiles])).sort((a, b) =>
            a.localeCompare(b, 'pl-PL'),
        )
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

                <SelectFilter
                    labelAll="Wszystkie etykiety"
                    options={labels}
                    selected={selectedLabel}
                    onSelect={setSelectedLabel}
                />
            </div>
        </section>
    )
}

export default FilesFilters
