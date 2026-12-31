import React, { useEffect, useState } from 'react'
import {
    ArrowDownTrayIcon,
    DocumentTextIcon,
    TableCellsIcon,
    PresentationChartBarIcon,
    PhotoIcon,
    PencilSquareIcon,
    TrashIcon,
} from '@heroicons/react/24/outline'
import type { FileItem } from './FilesFilters'
import FileLabelChip from './FileLabelChip'
import ImagePreviewModal from './ImagePreviewModal'
import { downloadFile } from '../../api/files'
import { getFileExtension, isImageExtension } from '../../constants/files'

interface FileCardProps {
    file: FileItem
    currentUserId: string | null
    canManage?: boolean
    isBusy?: boolean
    onOpen: (file: FileItem) => void
    onDownload: (file: FileItem) => void
    onEdit?: (file: FileItem) => void
    onDelete: (file: FileItem) => void
}

const FileCard: React.FC<FileCardProps> = ({
    file,
    currentUserId,
    canManage,
    isBusy = false,
    onOpen,
    onDownload,
    onEdit,
    onDelete,
}) => {
    const [thumbUrl, setThumbUrl] = useState<string | null>(null)
    const [isPreviewOpen, setIsPreviewOpen] = useState(false)
    const isOwner = Boolean(currentUserId && file.authorId === currentUserId)
    const canEdit = canManage ?? isOwner
    const isImage = isImageExtension(getFileExtension(file.name))

    useEffect(() => {
        if (!isImage) return

        let cancelled = false
        let objectUrl: string | null = null

        void (async () => {
            try {
                const { blob } = await downloadFile(file.id, file.name)
                if (cancelled) return
                objectUrl = URL.createObjectURL(blob)
                setThumbUrl(objectUrl)
            } catch {
                // ikona jako fallback
            }
        })()

        return () => {
            cancelled = true
            if (objectUrl) URL.revokeObjectURL(objectUrl)
        }
    }, [file.id, file.name, isImage])

    const formatExtensionTag = (type: string): string => {
        const match = type.match(/\((.*?)\)/)
        if (match?.[1]) return match[1].toUpperCase()

        const mapping: Record<string, string> = {
            Word: 'DOCX',
            Excel: 'XLSX',
            PowerPoint: 'PPTX',
            Archiwa: 'ZIP',
            PDF: 'PDF',
            SVG: 'SVG',
            Inne: 'FILE',
        }

        return mapping[type] || type.toUpperCase()
    }

    const renderFileIcon = () => {
        const extension = file.name.split('.').pop()?.toLowerCase()

        if (extension === 'xlsx' || extension === 'xls') {
            return <TableCellsIcon className="h-8 w-8" />
        }
        if (extension === 'pptx' || extension === 'ppt') {
            return <PresentationChartBarIcon className="h-8 w-8" />
        }
        if (isImage) {
            return <PhotoIcon className="h-8 w-8" />
        }
        return <DocumentTextIcon className="h-8 w-8" />
    }

    return (
        <li className="relative flex w-full flex-col gap-6 rounded-[10px] border border-slate-200 bg-white px-6 py-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 items-start gap-4">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-slate-100 text-slate-500">
                    {isImage && thumbUrl ? (
                        <button
                            type="button"
                            onClick={() => {
                                setIsPreviewOpen(true)
                            }}
                            className="h-full w-full overflow-hidden"
                            aria-label={`Pokaż podgląd obrazu ${file.name}`}
                            disabled={isBusy}
                        >
                            <img
                                src={thumbUrl}
                                alt={file.name}
                                className="h-full w-full object-cover transition duration-200 hover:scale-[1.02]"
                            />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => onOpen(file)}
                            className="flex h-full w-full items-center justify-center"
                            disabled={isBusy}
                        >
                            {renderFileIcon()}
                        </button>
                    )}
                </div>

                <div className="min-w-0 flex-1">
                    <button
                        type="button"
                        onClick={() => onOpen(file)}
                        className="truncate text-left font-segoe-ui text-lg text-slate-900 hover:text-scrumdone-blue-main"
                        disabled={isBusy}
                    >
                        {file.name}
                    </button>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-slate-900">
                            {formatExtensionTag(file.type)}
                        </span>

                        {file.project ? (
                            <div className="flex items-center gap-2">
                                <span className="text-base font-bold leading-none">·</span>
                                <span>{file.project}</span>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2">
                                <span className="text-base font-bold leading-none">·</span>
                                <span>Bez projektu</span>
                            </div>
                        )}

                        {file.size ? (
                            <div className="flex items-center gap-2">
                                <span className="text-base font-bold leading-none">·</span>
                                <span>{file.size}</span>
                            </div>
                        ) : null}
                        {file.author ? (
                            <div className="flex items-center gap-2">
                                <span className="text-base font-bold leading-none">·</span>
                                <span>{file.author}</span>
                            </div>
                        ) : null}
                        {file.date ? (
                            <div className="flex items-center gap-2">
                                <span className="text-base font-bold leading-none">·</span>
                                <span>{file.date}</span>
                            </div>
                        ) : null}
                        {!file.isPublic ? (
                            <div className="flex items-center gap-2">
                                <span className="text-base font-bold leading-none">·</span>
                                <span>Prywatny</span>
                            </div>
                        ) : null}
                    </div>
                    {file.description ? (
                        <p className="mt-2 text-sm text-slate-600">{file.description}</p>
                    ) : null}
                    {file.labels.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {file.labels.map((label) => (
                                <FileLabelChip key={label.id} label={label} />
                            ))}
                        </div>
                    ) : null}
                </div>
            </div>

            <div className="absolute top-6 right-6 flex gap-2">
                <button
                    type="button"
                    onClick={() => onDownload(file)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-black transition-colors hover:border-scrumdone-blue-main hover:text-scrumdone-blue-main disabled:opacity-60"
                >
                    <ArrowDownTrayIcon className="h-4 w-4" />
                    Pobierz
                </button>
                {canEdit && onEdit ? (
                    <button
                        type="button"
                        onClick={() => onEdit(file)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-black transition-colors hover:border-scrumdone-blue-main hover:text-scrumdone-blue-main disabled:opacity-60"
                    >
                        <PencilSquareIcon className="h-4 w-4" />
                        Edytuj
                    </button>
                ) : null}
                {canEdit ? (
                    <button
                        type="button"
                        onClick={() => onDelete(file)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-black transition-colors hover:border-red-400 hover:text-red-600 disabled:opacity-60"
                    >
                        <TrashIcon className="h-4 w-4" />
                        Usuń
                    </button>
                ) : null}
            </div>

            <ImagePreviewModal
                isOpen={isPreviewOpen}
                imageUrl={thumbUrl ?? ''}
                imageAlt={file.name}
                title={file.name}
                description={[file.size, file.date].filter(Boolean).join(' · ')}
                onClose={() => setIsPreviewOpen(false)}
            />
        </li>
    )
}

export default FileCard
