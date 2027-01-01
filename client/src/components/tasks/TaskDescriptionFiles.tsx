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
import { ApiError } from '../../api/client'
import { deleteFile, triggerBrowserDownload, uploadFile } from '../../api/files'
import {
  formatFileSize,
  getFileExtension,
  getImageMimeType,
  isImageExtension,
  isPdfExtension,
  MAX_FILE_SIZE_BYTES,
  validateUploadFile,
} from '../../constants/files'
import { FILES_QUERY_KEY, useAssignmentFiles } from '../../hooks/files/useFiles'
import { useImagePreview } from '../../hooks/files/useImagePreview'
import { useCurrentUser } from '../../hooks/users/useCurrentUser'
import { useIsAdmin } from '../../hooks/users/useIsAdmin'
import { openFile, showPdf } from '../../lib/openFile'
import { canManageFile, getFileActionErrorMessage } from '../../lib/fileAccess'
import type { FileDto } from '../../types/file'
import FileThumbnail from '../files/FileThumbnail'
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
  const pendingAddsRef = useRef<PendingAdd[]>([])
  const pendingDeleteIdsRef = useRef<string[]>([])

  const [isDragging, setIsDragging] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyFileId, setBusyFileId] = useState<string | null>(null)
  const { preview, openPreview, closePreview } = useImagePreview()
  const [pendingAdds, setPendingAdds] = useState<PendingAdd[]>([])
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[]>([])
  const [isCommitting, setIsCommitting] = useState(false)

  const { data, isLoading, isError, error: listError } = useAssignmentFiles(assignmentId)
  const { currentUserId } = useCurrentUser()
  const isAdmin = useIsAdmin()

  const serverFiles = useMemo(() => data ?? [], [data])

  pendingAddsRef.current = pendingAdds
  pendingDeleteIdsRef.current = pendingDeleteIds

  const displayItems = useMemo<DisplayItem[]>(() => {
    const remote = serverFiles
      .filter((file) => !pendingDeleteIds.includes(file.id))
      .map((file) => ({ kind: 'remote' as const, file }))
    const local = pendingAdds.map((pending) => ({ kind: 'local' as const, pending }))
    return [...remote, ...local]
  }, [serverFiles, pendingAdds, pendingDeleteIds])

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
          // Najpierw dodawanie: gdy upload padnie, nic jeszcze nie zostało usunięte.
          // Wgrany plik od razu znika z kolejki, więc ponowny zapis nie doda go drugi raz.
          for (const item of toUpload) {
            await uploadFile({ file: item.file, assignmentId })
            clearPendingAdds([item])
            setPendingAdds((prev) => prev.filter((add) => add.localId !== item.localId))
          }
          for (const id of toDelete) {
            try {
              await deleteFile(id)
            } catch (err) {
              // 404: pliku już nie ma, np. usunęła go poprzednia, przerwana próba zapisu.
              if (!(err instanceof ApiError && err.status === 404)) throw err
            }
          }
        } finally {
          // Także po błędzie: część zmian mogła się już zapisać.
          await queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY })
          setIsCommitting(false)
        }
        setPendingDeleteIds([])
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
    return () => {
      clearPendingAdds(pendingAddsRef.current)
    }
  }, [clearPendingAdds])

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
      const previewUrl = getImageMimeType(extension) ? URL.createObjectURL(file) : null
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
      await openFile(queryClient, file, (blob) =>
        openPreview(
          blob,
          file.name,
          `${formatFileSize(file.sizeBytes)} · ${formatAttachmentDate(file.createdAt)}`,
        ),
      )
    } catch (err) {
      setActionError(getFileActionErrorMessage(err, 'Nie udało się otworzyć pliku.'))
    } finally {
      setBusyFileId(null)
    }
  }

  const openLocalFile = (pending: PendingAdd) => {
    const extension = getFileExtension(pending.file.name)
    if (pending.previewUrl) {
      openPreview(
        pending.file,
        pending.file.name,
        `${formatFileSize(pending.file.size)} · (niezapisane)`,
      )
      return
    }

    if (isPdfExtension(extension)) {
      showPdf(pending.file, pending.file.name)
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
              const canDelete = canManageFile(file, currentUserId, isAdmin)
              const isBusy = busyFileId === file.id || isCommitting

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
                      <FileThumbnail file={file} fallback={<FileTypeIcon name={file.name} />} />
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
                    {pending.previewUrl ? (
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
