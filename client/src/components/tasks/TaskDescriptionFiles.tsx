import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  DocumentTextIcon,
  PhotoIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline'
import { useQueryClient } from '@tanstack/react-query'
import { deleteFile, downloadFile, triggerBrowserDownload, uploadFile } from '../../api/files'
import { ApiError } from '../../api/client'
import {
  formatFileSize,
  getFileExtension,
  isImageExtension,
  isPdfExtension,
  MAX_FILE_SIZE_BYTES,
  validateUploadFile,
} from '../../constants/files'
import { FILES_QUERY_KEY, useAssignmentFiles } from '../../hooks/files/useFiles'
import { useCurrentUser } from '../../hooks/users/useCurrentUser'
import { useIsAdmin } from '../../hooks/users/useIsAdmin'
import type { FileDto } from '../../types/file'
import ImagePreviewModal from '../files/ImagePreviewModal'

export type TaskDescriptionFilesHandle = {
  hasPendingChanges: () => boolean
  commit: () => Promise<void>
  discard: () => void
}

type TaskDescriptionFilesProps = {
  assignmentId: string
  isEditing: boolean
}

type PendingAdd = {
  localId: string
  file: File
  previewUrl: string | null
}

type ImagePreviewState = {
  url: string
  name: string
  description: string
}

type DisplayItem =
  | { kind: 'remote'; file: FileDto }
  | { kind: 'local'; pending: PendingAdd }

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

export const TaskDescriptionFiles = forwardRef<
  TaskDescriptionFilesHandle,
  TaskDescriptionFilesProps
>(function TaskDescriptionFiles({ assignmentId, isEditing }, ref) {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const lightboxUrlRef = useRef<string | null>(null)
  const pendingAddsRef = useRef<PendingAdd[]>([])
  const pendingDeleteIdsRef = useRef<string[]>([])

  const [isDragging, setIsDragging] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyFileId, setBusyFileId] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImagePreviewState | null>(null)
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({})
  const [pendingAdds, setPendingAdds] = useState<PendingAdd[]>([])
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([])
  const [isCommitting, setIsCommitting] = useState(false)

  const { data, isLoading, isError, error: listError } = useAssignmentFiles(assignmentId)
  const { currentUserId } = useCurrentUser()
  const isAdmin = useIsAdmin()

  const serverFiles = useMemo(() => data?.items ?? [], [data?.items])

  pendingAddsRef.current = pendingAdds
  pendingDeleteIdsRef.current = pendingDeleteIds

  const displayItems = useMemo<DisplayItem[]>(() => {
    const remote = serverFiles
      .filter((file) => !pendingDeleteIds.includes(file.id))
      .map((file) => ({ kind: 'remote' as const, file }))
    const local = pendingAdds.map((pending) => ({ kind: 'local' as const, pending }))
    return [...remote, ...local]
  }, [serverFiles, pendingAdds, pendingDeleteIds])

  const imageFileKey = useMemo(
    () =>
      displayItems
        .filter(
          (item): item is Extract<DisplayItem, { kind: 'remote' }> =>
            item.kind === 'remote' && isImageExtension(getFileExtension(item.file.name)),
        )
        .map((item) => item.file.id)
        .sort()
        .join(','),
    [displayItems],
  )

  const clearPendingAdds = useCallback((adds: PendingAdd[]) => {
    for (const item of adds) {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
    }
  }, [])

  const discard = useCallback(() => {
    clearPendingAdds(pendingAddsRef.current)
    setPendingAdds([])
    setPendingDeleteIds([])
    setValidationError(null)
    setActionError(null)
  }, [clearPendingAdds])

  useImperativeHandle(
    ref,
    () => ({
      hasPendingChanges: () =>
        pendingAddsRef.current.length > 0 || pendingDeleteIdsRef.current.length > 0,
      discard,
      commit: async () => {
        const toUpload = [...pendingAddsRef.current]
        const toDelete = [...pendingDeleteIdsRef.current]
        if (toUpload.length === 0 && toDelete.length === 0) return

        setIsCommitting(true)
        setActionError(null)
        try {
          for (const id of toDelete) {
            await deleteFile(id)
          }
          for (const item of toUpload) {
            await uploadFile({ file: item.file, assignmentId })
          }
          clearPendingAdds(toUpload)
          setPendingAdds([])
          setPendingDeleteIds([])
          await queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY })
        } finally {
          setIsCommitting(false)
        }
      },
    }),
    [assignmentId, clearPendingAdds, discard, queryClient],
  )

  useEffect(() => {
    if (!isEditing) {
      discard()
    }
  }, [isEditing, discard])

  useEffect(() => {
    let cancelled = false
    const createdUrls: string[] = []

    const imageFiles = serverFiles.filter(
      (file) =>
        !pendingDeleteIds.includes(file.id) &&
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
            // ikona jako fallback
          }
        }),
      )
      if (!cancelled) setThumbUrls(next)
    })()

    return () => {
      cancelled = true
      createdUrls.forEach((url) => URL.revokeObjectURL(url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageFileKey])

  useEffect(() => {
    return () => {
      if (lightboxUrlRef.current) {
        URL.revokeObjectURL(lightboxUrlRef.current)
        lightboxUrlRef.current = null
      }
      clearPendingAdds(pendingAddsRef.current)
    }
  }, [clearPendingAdds])

  const closePreview = useCallback(() => {
    if (lightboxUrlRef.current) {
      URL.revokeObjectURL(lightboxUrlRef.current)
      lightboxUrlRef.current = null
    }
    setPreview(null)
  }, [])

  const stageSelectedFiles = useCallback((fileList: FileList | File[]) => {
    const selected = Array.from(fileList)
    if (selected.length === 0) return

    setValidationError(null)
    setActionError(null)

    const nextAdds: PendingAdd[] = []
    for (const file of selected) {
      const message = validateUploadFile(file)
      if (message) {
        setValidationError(message)
        continue
      }

      const extension = getFileExtension(file.name)
      const previewUrl = isImageExtension(extension) ? URL.createObjectURL(file) : null
      nextAdds.push({
        localId: crypto.randomUUID(),
        file,
        previewUrl,
      })
    }

    if (nextAdds.length > 0) {
      setPendingAdds((prev) => [...prev, ...nextAdds])
    }
  }, [])

  const openRemoteFile = async (file: FileDto) => {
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

  const openLocalFile = (pending: PendingAdd) => {
    const extension = getFileExtension(pending.file.name)
    if (isImageExtension(extension) && pending.previewUrl) {
      setPreview({
        url: pending.previewUrl,
        name: pending.file.name,
        description: `${formatFileSize(pending.file.size)} · (niezapisane)`,
      })
      return
    }

    if (isPdfExtension(extension)) {
      const url = URL.createObjectURL(pending.file)
      window.open(url, '_blank', 'noopener,noreferrer')
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      return
    }

    triggerBrowserDownload(pending.file, pending.file.name)
  }

  const handleDeleteRemote = (file: FileDto, event: React.MouseEvent) => {
    event.stopPropagation()
    setPendingDeleteIds((prev) => (prev.includes(file.id) ? prev : [...prev, file.id]))
  }

  const handleDeleteLocal = (localId: string, event: React.MouseEvent) => {
    event.stopPropagation()
    setPendingAdds((prev) => {
      const target = prev.find((item) => item.localId === localId)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((item) => item.localId !== localId)
    })
  }

  if (!isEditing && !isLoading && serverFiles.length === 0 && !isError) {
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
          if (event.target.files?.length) stageSelectedFiles(event.target.files)
          event.target.value = ''
        }}
      />

      <div className="flex flex-wrap gap-4">
        {isLoading ? (
          <p className="text-sm text-slate-500 animate-pulse">Ładowanie plików…</p>
        ) : (
          displayItems.map((item) => {
            if (item.kind === 'remote') {
              const { file } = item
              const isOwner = Boolean(currentUserId && file.authorId === currentUserId)
              const canDelete = isOwner || isAdmin || file.isPublic
              const isBusy = busyFileId === file.id || isCommitting
              const thumbUrl = thumbUrls[file.id]
              const isImage = isImageExtension(getFileExtension(file.name))

              return (
                <div key={file.id} className="group relative w-24">
                  <button
                    type="button"
                    onClick={() => void openRemoteFile(file)}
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
                      <p className="text-[11px] text-slate-400">
                        {formatAttachmentDate(file.createdAt)}
                      </p>
                    </div>
                  </button>

                  {isEditing && canDelete ? (
                    <button
                      type="button"
                      title="Usuń plik"
                      onClick={(event) => handleDeleteRemote(file, event)}
                      disabled={isBusy}
                      className="absolute -right-1 -top-1 rounded-full border border-slate-200 bg-white p-1 text-slate-500 shadow-sm hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              )
            }

            const { pending } = item
            const isImage = isImageExtension(getFileExtension(pending.file.name))

            return (
              <div key={pending.localId} className="group relative w-24">
                <button
                  type="button"
                  onClick={() => openLocalFile(pending)}
                  disabled={isCommitting}
                  className="w-full text-left disabled:opacity-60"
                  title="Otwórz / pobierz"
                >
                  <div
                    className={`mb-2 flex ${TILE_CLASS} items-center justify-center overflow-hidden rounded-lg border border-dashed border-scrumdone-blue-main/40 bg-slate-100 transition group-hover:border-scrumdone-blue-main`}
                  >
                    {isImage && pending.previewUrl ? (
                      <img
                        src={pending.previewUrl}
                        alt={pending.file.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FileTypeIcon name={pending.file.name} />
                    )}
                  </div>
                  <div className="space-y-0.5">
                    <p className="truncate text-[11px] font-medium text-slate-500">
                      {pending.file.name}
                    </p>
                    <p className="text-[11px] text-scrumdone-blue-main">Niezapisane</p>
                  </div>
                </button>

                {isEditing ? (
                  <button
                    type="button"
                    title="Usuń plik"
                    onClick={(event) => handleDeleteLocal(pending.localId, event)}
                    disabled={isCommitting}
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
                stageSelectedFiles(event.dataTransfer.files)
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

      {isEditing && isCommitting ? (
        <p className="text-sm text-slate-500 animate-pulse">Zapisywanie plików…</p>
      ) : null}

      {isEditing ? (
        <p className="text-[11px] text-slate-400">
          Maks. {MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB na plik. Zmiany plików zapiszą się dopiero po
          „Zapisz”.
        </p>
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
})
