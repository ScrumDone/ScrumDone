import React, { useCallback, useMemo, useState } from 'react'
import { DocumentTextIcon, PlusIcon } from '@heroicons/react/24/outline'
import { useQueryClient } from '@tanstack/react-query'
import SideBar from '../../components/layout/SideBar'
import TopBar from '../../components/layout/TopBar'
import FilesFilters, { type FileItem, type FileType } from '../../components/files/FilesFilters'
import FileVisibilityToggle from '../../components/files/FileVisibilityToggle'
import FileCard from '../../components/files/FileCard'
import FileAddModal, { type FileAddPayload } from '../../components/files/FileAddModal'
import FileEditModal from '../../components/files/FileEditModal'
import FileLabelsManager from '../../components/files/FileLabelsManager'
import FilesListFooter from '../../components/files/FilesListFooter'
import ImagePreviewModal from '../../components/files/ImagePreviewModal'
import { downloadFile, triggerBrowserDownload, uploadFile } from '../../api/files'
import { formatFileSize, getFileExtension } from '../../constants/files'
import { FILES_QUERY_KEY, useLibraryFiles } from '../../hooks/files/useFiles'
import { useImagePreview } from '../../hooks/files/useImagePreview'
import { useDeleteFile } from '../../hooks/files/useDeleteFile'
import { useCurrentUser } from '../../hooks/users/useCurrentUser'
import { useIsAdmin } from '../../hooks/users/useIsAdmin'
import { useUsers } from '../../hooks/users/useUsers'
import { useProjects } from '../../hooks/projects/useProjects'
import { useFileLabels } from '../../hooks/files/useFileLabels'
import { openFile as openStoredFile } from '../../lib/openFile'
import { canManageFile, getFileActionErrorMessage } from '../../lib/fileAccess'
import type { FileDto } from '../../types/file'

const getTypeFromFilename = (name: string): FileType => {
  const ext = getFileExtension(name)
  switch (ext) {
    case 'pdf':
      return 'PDF'
    case 'doc':
    case 'docx':
      return 'Word'
    case 'xls':
    case 'xlsx':
      return 'Excel'
    case 'ppt':
    case 'pptx':
      return 'PowerPoint'
    case 'png':
      return 'Obrazy (PNG)'
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'webp':
      return 'Obrazy (JPG)'
    case 'svg':
      return 'SVG'
    case 'zip':
    case 'rar':
    case '7z':
      return 'Archiwa'
    default:
      return 'Inne'
  }
}

const formatDateLabel = (iso: string): string => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

const FilesPage: React.FC = () => {
  const queryClient = useQueryClient()
  const [filteredFiles, setFilteredFiles] = useState<FileItem[]>([])
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [busyFileId, setBusyFileId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editingFile, setEditingFile] = useState<FileDto | null>(null)
  const [showAttachedFiles, setShowAttachedFiles] = useState(false)

  const [labelId, setLabelId] = useState<string | null>(null)
  const { preview, openPreview, closePreview } = useImagePreview()

  const { items, totalCount, isLoading, isError, error: listError, hasMore, isLoadingMore, loadMore } =
    useLibraryFiles({ includeAttached: showAttachedFiles, labelId })
  const { data: fileLabels = [] } = useFileLabels()
  const deleteMutation = useDeleteFile()
  const { currentUserId } = useCurrentUser()
  const isAdmin = useIsAdmin()
  const { data: usersPage } = useUsers(1, 100)
  const { data: projectsPage } = useProjects({ page: 1, limit: 100 })

  const authorNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const user of usersPage?.items ?? []) {
      map.set(user.id, user.name || user.id)
    }
    return map
  }, [usersPage?.items])

  const projectNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const project of projectsPage?.items ?? []) {
      map.set(project.id, project.name)
    }
    return map
  }, [projectsPage?.items])

  const mapFile = useCallback(
    (file: FileDto): FileItem => {
      const author =
        currentUserId && file.authorId === currentUserId
          ? 'Ty'
          : (authorNameById.get(file.authorId) ?? 'Użytkownik')

      return {
        id: file.id,
        name: file.name,
        project: file.projectId ? (projectNameById.get(file.projectId) ?? 'Projekt') : null,
        projectId: file.projectId,
        type: getTypeFromFilename(file.name),
        author,
        authorId: file.authorId,
        date: formatDateLabel(file.createdAt),
        size: formatFileSize(file.sizeBytes),
        sizeBytes: file.sizeBytes,
        createdAt: file.createdAt,
        ...(file.description ? { description: file.description } : {}),
        isPublic: file.isPublic,
        labels: file.labels ?? [],
      }
    },
    [authorNameById, currentUserId, projectNameById],
  )

  const allFiles = useMemo(() => items.map(mapFile), [items, mapFile])

  const handleFilteredFilesChange = useCallback((next: FileItem[]) => {
    setFilteredFiles(next)
  }, [])

  const openFile = async (file: FileItem) => {
    setActionError(null)
    setBusyFileId(file.id)
    try {
      await openStoredFile(queryClient, file, (blob) =>
        openPreview(blob, file.name, [file.size, file.date].filter(Boolean).join(' · ')),
      )
    } catch (err) {
      setActionError(getFileActionErrorMessage(err, 'Nie udało się otworzyć pliku.'))
    } finally {
      setBusyFileId(null)
    }
  }

  const handleDownload = async (file: FileItem) => {
    setActionError(null)
    setBusyFileId(file.id)
    try {
      const { blob, filename } = await downloadFile(file.id, file.name)
      triggerBrowserDownload(blob, filename)
    } catch (err) {
      setActionError(getFileActionErrorMessage(err, 'Nie udało się pobrać pliku.'))
    } finally {
      setBusyFileId(null)
    }
  }

  const handleDelete = (file: FileItem) => {
    if (!window.confirm(`Usunąć plik „${file.name}”?`)) return
    setActionError(null)
    deleteMutation.mutate(file.id, {
      onError: (err) => setActionError(getFileActionErrorMessage(err, 'Nie udało się usunąć pliku.')),
    })
  }

  const handleAddFile = async (payload: FileAddPayload) => {
    setActionError(null)
    setIsUploading(true)
    try {
      await uploadFile({
        file: payload.file,
        ...(payload.projectId ? { projectId: payload.projectId } : {}),
        ...(payload.description ? { description: payload.description } : {}),
        ...(payload.isPublic != null ? { isPublic: payload.isPublic } : {}),
        ...(payload.labelIds?.length ? { labelIds: payload.labelIds } : {}),
      })
      await queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY })
      setIsModalOpen(false)
    } catch (err) {
      setActionError(getFileActionErrorMessage(err, 'Nie udało się dodać pliku.'))
      throw err
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#F9FAFB]">
      <SideBar />
      <TopBar />
      <main className="ml-64 pt-(--app-header-h)">
        <div className="mx-auto max-w-list px-4 py-6 sm:px-8 3xl:max-w-list-wide">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-8">
            <h1 className="font-segoe-ui text-[1.5rem] leading-8 font-normal tracking-tight text-black antialiased">
              Pliki
            </h1>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg bg-scrumdone-blue-main px-4 text-sm leading-2.5 font-medium whitespace-nowrap text-white transition-all hover:bg-[#00A0DD] active:scale-95"
            >
              <PlusIcon className="h-4 w-4 stroke-2" />
              Dodaj plik
            </button>
          </div>

          <FileLabelsManager />

          <FilesFilters
            files={allFiles}
            labelOptions={fileLabels}
            onLabelChange={setLabelId}
            onFilteredFilesChange={handleFilteredFilesChange}
          />

          <FileVisibilityToggle
            pressed={showAttachedFiles}
            onPressedChange={setShowAttachedFiles}
            label="Pokaż też pliki projektów i zadań"
          />

          {actionError ? <p className="mt-4 text-sm text-red-600">{actionError}</p> : null}
          {isError ? (
            <p className="mt-4 text-sm text-red-600">
              {listError?.message || 'Nie udało się pobrać listy plików.'}
            </p>
          ) : null}

          <section className="mt-6">
            {isLoading ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <p className="animate-pulse text-sm text-slate-500">Ładowanie plików...</p>
              </div>
            ) : filteredFiles.length > 0 ? (
              <ul className="flex flex-col gap-4">
                {filteredFiles.map((file) => (
                  <FileCard
                    key={file.id}
                    file={file}
                    currentUserId={currentUserId}
                    canManage={canManageFile(file, currentUserId, isAdmin)}
                    isBusy={busyFileId === file.id || deleteMutation.isPending || isUploading}
                    onOpen={(f) => void openFile(f)}
                    onDownload={(f) => void handleDownload(f)}
                    onEdit={(f) => {
                      const source = items.find((item) => item.id === f.id)
                      if (source) setEditingFile(source)
                    }}
                    onDelete={handleDelete}
                  />
                ))}
              </ul>
            ) : (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <DocumentTextIcon className="mb-4 h-14 w-14 text-slate-400" />
                <h3 className="text-xl font-semibold text-slate-800">Brak plików</h3>
                <p className="mt-1 text-sm text-slate-500">
                  {hasMore
                    ? 'Nie ma takich wśród wczytanych plików. Załaduj więcej albo zmień filtry.'
                    : 'Dodaj plik albo zmień filtry wyszukiwania.'}
                </p>
              </div>
            )}
            <FilesListFooter
              loadedCount={items.length}
              totalCount={totalCount}
              hasMore={hasMore}
              isLoadingMore={isLoadingMore}
              onLoadMore={loadMore}
              localFilters="Wyszukiwanie oraz filtry projektu i typu"
            />
          </section>
        </div>
      </main>

      <FileAddModal
        isOpen={isModalOpen}
        isSubmitting={isUploading}
        onClose={() => {
          if (!isUploading) setIsModalOpen(false)
        }}
        onSave={handleAddFile}
      />

      <ImagePreviewModal
        isOpen={Boolean(preview)}
        imageUrl={preview?.url ?? ''}
        imageAlt={preview?.name ?? ''}
        title={preview?.name ?? ''}
        description={preview?.description ?? ''}
        onClose={closePreview}
      />

      <FileEditModal file={editingFile} onClose={() => setEditingFile(null)} />
    </div>
  )
}

export default FilesPage
