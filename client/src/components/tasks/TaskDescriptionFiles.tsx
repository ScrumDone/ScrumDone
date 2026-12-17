import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DocumentTextIcon,
  PhotoIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { downloadFile, triggerBrowserDownload } from '../../api/files'
import { ApiError } from '../../api/client'
import {
  formatFileSize,
  getFileExtension,
  isImageExtension,
  isPdfExtension,
  MAX_FILE_SIZE_BYTES,
  validateUploadFile,
} from '../../constants/files'
import { useAssignmentFiles } from '../../hooks/files/useFiles'
import { useFileUpload } from '../../hooks/files/useFileUpload'
import { useDeleteFile } from '../../hooks/files/useDeleteFile'
import { useCurrentUser } from '../../hooks/users/useCurrentUser'
import type { FileDto } from '../../types/file'
import ImagePreviewModal from '../files/ImagePreviewModal'

type TaskDescriptionFilesProps = {
  assignmentId: string
  isEditing: boolean
}

type ImagePreviewState = {
  url: string
  name: string
  description: string
}

const TILE_CLASS = 'h-24 w-24'

function formatAttachmentDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function FileTypeIcon({ name }: { name: string }) {
  if (isImageExtension(getFileExtension(name))) {
    return <PhotoIcon className="h-8 w-8 text-slate-500" />
  }
  return <DocumentTextIcon className="h-8 w-8 text-slate-500" />
}

export const TaskDescriptionFiles: React.FC<TaskDescriptionFilesProps> = ({
  assignmentId,
  isEditing,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const lightboxUrlRef = useRef<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyFileId, setBusyFileId] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImagePreviewState | null>(null)
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({})

  const { data, isLoading, isError, error: listError } = useAssignmentFiles(assignmentId)
  const { upload, cancel, progress, isUploading, error: uploadError, retry } = useFileUpload()
  const deleteMutation = useDeleteFile()
  const { currentUserId } = useCurrentUser()

  const files = data?.items ?? []
  const imageFileKey = useMemo(
    () =>
      (data?.items ?? [])
        .filter((file) => isImageExtension(getFileExtension(file.name)))
        .map((file) => file.id)
        .sort()
        .join(','),
    [data?.items],
  )

  useEffect(() => {
    let cancelled = false
    const createdUrls: string[] = []

    const imageFiles = files.filter((file) =>
      isImageExtension(getFileExtension(file.name)),
    )

    void (async () => {
      const next: Record<string, string> = {}

      await Promise.all(
        imageFiles.map(async (file) => {
          try {
            const { blob } = await downloadFile(file.id, file.name)
            if (cancelled) return
            const url = URL.createObjectURL(blob)
            createdUrls.push(url)
            next[file.id] = url
          } catch {
            // brak dostępu / błąd — zostaje ikona
          }
        }),
      )

      if (!cancelled) {
        setThumbUrls(next)
      }
    })()

    return () => {
      cancelled = true
      createdUrls.forEach((url) => URL.revokeObjectURL(url))
      setThumbUrls({})
    }
    // imageFileKey covers id set; files used only for names/ids of that set
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageFileKey])

  useEffect(() => {
    return () => {
      if (lightboxUrlRef.current) {
        URL.revokeObjectURL(lightboxUrlRef.current)
        lightboxUrlRef.current = null
      }
    }
  }, [])

  const closePreview = useCallback(() => {
    if (lightboxUrlRef.current) {
      URL.revokeObjectURL(lightboxUrlRef.current)
      lightboxUrlRef.current = null
    }
    setPreview(null)
  }, [])

  const handleSelectedFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const selected = Array.from(fileList)
      if (selected.length === 0) return

      setValidationError(null)
      setActionError(null)

      for (const file of selected) {
        const message = validateUploadFile(file)
        if (message) {
          setValidationError(message)
          continue
        }

        try {
          await upload({ file, assignmentId })
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return
          setActionError(err instanceof ApiError ? err.message : 'Nie udało się wgrać pliku.')
          return
        }
      }
    },
    [assignmentId, upload],
  )

  const openFile = async (file: FileDto) => {
    setActionError(null)
    setBusyFileId(file.id)
    try {
      const extension = getFileExtension(file.name)

      if (isImageExtension(extension)) {
        const existingThumb = thumbUrls[file.id]
        if (existingThumb) {
          setPreview({
            url: existingThumb,
            name: file.name,
            description: `${formatFileSize(file.sizeBytes)} · ${formatAttachmentDate(file.createdAt)}`,
          })
          return
        }

        const { blob, filename } = await downloadFile(file.id, file.name)
        if (lightboxUrlRef.current) URL.revokeObjectURL(lightboxUrlRef.current)
        const url = URL.createObjectURL(blob)
        lightboxUrlRef.current = url
        setPreview({
          url,
          name: filename,
          description: `${formatFileSize(file.sizeBytes)} · ${formatAttachmentDate(file.createdAt)}`,
        })
        return
      }

      const { blob, filename } = await downloadFile(file.id, file.name)

      if (isPdfExtension(extension)) {
        const url = URL.createObjectURL(blob)
        window.open(url, '_blank', 'noopener,noreferrer')
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
        return
      }

      triggerBrowserDownload(blob, filename)
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.status === 404
            ? 'Brak dostępu do pliku albo plik nie istnieje.'
            : err.message
          : 'Nie udało się otworzyć pliku.',
      )
    } finally {
      setBusyFileId(null)
    }
  }

  const handleDelete = (file: FileDto, event: React.MouseEvent) => {
    event.stopPropagation()
    if (!window.confirm(`Usunąć plik „${file.name}”?`)) return

    setActionError(null)
    deleteMutation.mutate(file.id, {
      onError: (err) => setActionError(err.message || 'Nie udało się usunąć pliku.'),
    })
  }

  if (!isEditing && !isLoading && files.length === 0 && !isError) {
    return null
  }

  return (
    <div className="mt-2 space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        multiple
        onChange={(event) => {
          if (event.target.files?.length) void handleSelectedFiles(event.target.files)
          event.target.value = ''
        }}
      />

      <div className="flex flex-wrap gap-4">
        {isLoading ? (
          <p className="text-sm text-slate-500 animate-pulse">Ładowanie plików…</p>
        ) : (
          files.map((file) => {
            const isOwner = Boolean(currentUserId && file.authorId === currentUserId)
            const isBusy = busyFileId === file.id || deleteMutation.isPending
            const thumbUrl = thumbUrls[file.id]
            const isImage = isImageExtension(getFileExtension(file.name))

            return (
              <div key={file.id} className="group relative w-24">
                <button
                  type="button"
                  onClick={() => void openFile(file)}
                  disabled={isBusy}
                  className="w-full text-left disabled:opacity-60"
                  title="Otwórz / pobierz"
                >
                  <div
                    className={`mb-2 flex ${TILE_CLASS} items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100 transition group-hover:border-scrumdone-blue-main`}
                  >
                    {isImage && thumbUrl ? (
                      <img
                        src={thumbUrl}
                        alt={file.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FileTypeIcon name={file.name} />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <p className="truncate text-[11px] font-medium text-slate-500">{file.name}</p>
                    <p className="text-[11px] text-slate-400">{formatAttachmentDate(file.createdAt)}</p>
                  </div>
                </button>

                {isEditing && isOwner ? (
                  <button
                    type="button"
                    title="Usuń plik"
                    onClick={(event) => handleDelete(file, event)}
                    disabled={isBusy}
                    className="absolute -right-1 -top-1 rounded-full border border-slate-200 bg-white p-1 text-slate-500 shadow-sm hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            )
          })
        )}

        {isEditing ? (
          <div
            onDragEnter={(event) => {
              event.preventDefault()
              setIsDragging(true)
            }}
            onDragOver={(event) => {
              event.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={(event) => {
              event.preventDefault()
              if (event.currentTarget.contains(event.relatedTarget as Node)) return
              setIsDragging(false)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setIsDragging(false)
              if (event.dataTransfer.files?.length) {
                void handleSelectedFiles(event.dataTransfer.files)
              }
            }}
            className={`flex ${TILE_CLASS} cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-2 text-center transition-colors ${
              isDragging
                ? 'border-scrumdone-blue-main bg-scrumdone-blue-200/40'
                : 'border-slate-300 bg-slate-50 hover:border-scrumdone-blue-main hover:bg-white'
            }`}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                fileInputRef.current?.click()
              }
            }}
          >
            <PlusIcon className="h-5 w-5 text-slate-500" />
            <span className="mt-1 text-[10px] leading-tight text-slate-500">Dodaj plik</span>
          </div>
        ) : null}
      </div>

      {isEditing && isUploading ? (
        <div className="max-w-sm rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-slate-700">
            <span>Wysyłanie… {progress}%</span>
            <button
              type="button"
              onClick={cancel}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800"
            >
              <XMarkIcon className="h-3.5 w-3.5" />
              Anuluj
            </button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-scrumdone-blue-main transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      ) : null}

      {isEditing && uploadError && !isUploading ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-red-600">
          <span>{uploadError.message}</span>
          <button
            type="button"
            onClick={() => {
              void retry().catch(() => undefined)
            }}
            className="font-medium underline"
          >
            Ponów
          </button>
        </div>
      ) : null}

      {isEditing ? (
        <p className="text-[11px] text-slate-400">Maks. {MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB na plik</p>
      ) : null}

      {validationError ? <p className="text-sm text-red-600">{validationError}</p> : null}
      {actionError ? <p className="text-sm text-red-600">{actionError}</p> : null}
      {isError ? (
        <p className="text-sm text-red-600">
          {listError?.message || 'Nie udało się pobrać plików.'}
        </p>
      ) : null}

      <ImagePreviewModal
        isOpen={Boolean(preview)}
        imageUrl={preview?.url ?? ''}
        imageAlt={preview?.name ?? ''}
        title={preview?.name ?? ''}
        description={preview?.description ?? ''}
        onClose={closePreview}
      />
    </div>
  )
}
