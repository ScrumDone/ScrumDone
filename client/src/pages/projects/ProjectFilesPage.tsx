import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentTextIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { useParams } from 'react-router-dom';
import SideBar from '../../components/layout/SideBar';
import TopBar from '../../components/layout/TopBar';
import ProjectTopBar from '../../components/projects/ProjectTopBar';
import ProjectFileRow from '../../components/files/ProjectFileCard';
import ImagePreviewModal from '../../components/files/ImagePreviewModal';
import FilesFilters, { type FileItem, type FileType } from '../../components/files/FilesFilters';
import { downloadFile, triggerBrowserDownload } from '../../api/files';
import {
  formatFileSize,
  getFileExtension,
  isImageExtension,
  isPdfExtension,
  MAX_FILE_SIZE_BYTES,
  validateUploadFile,
} from '../../constants/files';
import { useProjectFiles } from '../../hooks/files/useFiles';
import { useFileLabels } from '../../hooks/files/useFileLabels';
import { useFileUpload } from '../../hooks/files/useFileUpload';
import { useDeleteFile } from '../../hooks/files/useDeleteFile';
import { useCurrentUser } from '../../hooks/users/useCurrentUser';
import { useIsAdmin } from '../../hooks/users/useIsAdmin';
import { useUsers } from '../../hooks/users/useUsers';
import FileEditModal from '../../components/files/FileEditModal';
import { canManageFile, getFileActionErrorMessage } from '../../lib/fileAccess';
import type { FileDto } from '../../types/file';

type ImagePreviewState = {
  url: string;
  name: string;
  description: string;
};

const getTypeFromFilename = (name: string): FileType => {
  const ext = getFileExtension(name);
  switch (ext) {
    case 'pdf':
      return 'PDF';
    case 'doc':
    case 'docx':
      return 'Word';
    case 'xls':
    case 'xlsx':
      return 'Excel';
    case 'ppt':
    case 'pptx':
      return 'PowerPoint';
    case 'png':
      return 'Obrazy (PNG)';
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'webp':
      return 'Obrazy (JPG)';
    case 'svg':
      return 'SVG';
    case 'zip':
    case 'rar':
    case '7z':
      return 'Archiwa';
    default:
      return 'Inne';
  }
};

const ProjectFilesPage: React.FC = () => {
  const { projectId = '' } = useParams();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lightboxUrlRef = useRef<string | null>(null);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImagePreviewState | null>(null);
  const [editingFile, setEditingFile] = useState<FileDto | null>(null);
  const [showTaskFiles, setShowTaskFiles] = useState(false);
  const [filteredFiles, setFilteredFiles] = useState<FileItem[]>([]);

  const { data, isLoading, isError, error: listError } = useProjectFiles(projectId, true, !showTaskFiles);
  const { upload, cancel, progress, isUploading, error: uploadError, retry } = useFileUpload();
  const deleteMutation = useDeleteFile();
  const { currentUserId } = useCurrentUser();
  const isAdmin = useIsAdmin();
  const { data: usersPage } = useUsers(1, 100);
  const { data: fileLabels = [] } = useFileLabels();

  const files = data?.items ?? [];

  const authorNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const user of usersPage?.items ?? []) {
      map.set(user.id, user.name || user.id);
    }
    return map;
  }, [usersPage?.items]);

  useEffect(() => {
    return () => {
      if (lightboxUrlRef.current) {
        URL.revokeObjectURL(lightboxUrlRef.current);
        lightboxUrlRef.current = null;
      }
    };
  }, []);

  const closePreview = useCallback(() => {
    if (lightboxUrlRef.current) {
      URL.revokeObjectURL(lightboxUrlRef.current);
      lightboxUrlRef.current = null;
    }
    setPreview(null);
  }, []);

  const resolveAuthor = useCallback(
    (authorId: string) => {
      if (currentUserId && authorId === currentUserId) return 'Ty';
      return authorNameById.get(authorId) ?? 'Użytkownik';
    },
    [authorNameById, currentUserId],
  );

  const filterItems = useMemo<FileItem[]>(
    () =>
      files.map((file) => ({
        id: file.id,
        name: file.name,
        project: null,
        projectId: file.projectId,
        type: getTypeFromFilename(file.name),
        authorId: file.authorId,
        sizeBytes: file.sizeBytes,
        createdAt: file.createdAt,
        isPublic: file.isPublic,
        labels: file.labels ?? [],
        ...(file.description ? { description: file.description } : {}),
      })),
    [files],
  );

  const visibleFiles = useMemo(() => {
    const visibleIds = new Set(filteredFiles.map((file) => file.id));
    return files.filter((file) => visibleIds.has(file.id));
  }, [files, filteredFiles]);

  const handleFilteredFilesChange = useCallback((next: FileItem[]) => {
    setFilteredFiles(next);
  }, []);

  const handleSelectedFiles = useCallback(
    async (fileList: FileList | File[]) => {
      if (!projectId) return;
      const selected = Array.from(fileList);
      if (selected.length === 0) return;

      setValidationError(null);
      setActionError(null);

      for (const file of selected) {
        const message = validateUploadFile(file);
        if (message) {
          setValidationError(message);
          continue;
        }

        try {
          await upload({ file, projectId });
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setActionError(getFileActionErrorMessage(err, 'Nie udało się wgrać pliku.'));
          return;
        }
      }
    },
    [projectId, upload],
  );

  const openFile = async (file: FileDto) => {
    setActionError(null);
    setBusyFileId(file.id);
    try {
      const { blob, filename } = await downloadFile(file.id, file.name);
      const extension = getFileExtension(filename);

      if (isImageExtension(extension)) {
        if (lightboxUrlRef.current) URL.revokeObjectURL(lightboxUrlRef.current);
        const url = URL.createObjectURL(blob);
        lightboxUrlRef.current = url;
        setPreview({
          url,
          name: filename,
          description: `${formatFileSize(file.sizeBytes)} · ${resolveAuthor(file.authorId)}`,
        });
        return;
      }

      if (isPdfExtension(extension)) {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        return;
      }

      triggerBrowserDownload(blob, filename);
    } catch (err) {
      setActionError(getFileActionErrorMessage(err, 'Nie udało się otworzyć pliku.'));
    } finally {
      setBusyFileId(null);
    }
  };

  const handleDownload = async (file: FileDto) => {
    setActionError(null);
    setBusyFileId(file.id);
    try {
      const { blob, filename } = await downloadFile(file.id, file.name);
      triggerBrowserDownload(blob, filename);
    } catch (err) {
      setActionError(getFileActionErrorMessage(err, 'Nie udało się pobrać pliku.'));
    } finally {
      setBusyFileId(null);
    }
  };

  const handleDelete = (file: FileDto) => {
    if (!window.confirm(`Usunąć plik „${file.name}”?`)) return;
    setActionError(null);
    deleteMutation.mutate(file.id, {
      onError: (err) => setActionError(getFileActionErrorMessage(err, 'Nie udało się usunąć pliku.')),
    });
  };

  return (
    <div className="min-h-screen w-full bg-[#F9FAFB]">
      <SideBar />
      <TopBar />

      <main className="ml-64 pt-(--app-header-h)">
        <ProjectTopBar projectId={projectId} />

        <div className="mx-auto w-full max-w-work px-6 py-6">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-segoe-ui text-2xl tracking-[-0.44px] text-black">Pliki projektu</h2>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || !projectId}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-scrumdone-blue-main px-4 py-2 text-sm font-medium text-white transition hover:bg-[#00A0DD] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <PlusIcon className="h-4 w-4" />
              Dodaj plik
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            multiple
            onChange={(event) => {
              if (event.target.files?.length) void handleSelectedFiles(event.target.files);
              event.target.value = '';
            }}
          />

          {isUploading ? (
            <div className="mb-4 max-w-md rounded-lg border border-slate-200 bg-white px-4 py-3">
              <div className="mb-2 flex items-center justify-between gap-3 text-sm text-slate-700">
                <span>Wysyłanie… {progress}%</span>
                <button
                  type="button"
                  onClick={cancel}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800"
                >
                  <XMarkIcon className="h-4 w-4" />
                  Anuluj
                </button>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-scrumdone-blue-main transition-[width]"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : null}

          {uploadError && !isUploading ? (
            <div className="mb-4 flex flex-wrap items-center gap-3 text-sm text-red-600">
              <span>{uploadError.message}</span>
              <button
                type="button"
                onClick={() => {
                  void retry().catch(() => undefined);
                }}
                className="font-medium underline"
              >
                Ponów
              </button>
            </div>
          ) : null}

          <p className="mb-3 text-xs text-slate-500">
            Maks. {MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB na plik
          </p>

          <div className="mb-4">
            <FilesFilters
              files={filterItems}
              hideProjectFilter
              labelOptions={fileLabels.map((label) => label.name)}
              onFilteredFilesChange={handleFilteredFilesChange}
            />
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={showTaskFiles}
                onChange={(event) => setShowTaskFiles(event.target.checked)}
              />
              Pokaż pliki zadań
            </label>
          </div>

          {validationError ? <p className="mb-3 text-sm text-red-600">{validationError}</p> : null}
          {actionError ? <p className="mb-3 text-sm text-red-600">{actionError}</p> : null}
          {isError ? (
            <p className="mb-3 text-sm text-red-600">
              {listError?.message || 'Nie udało się pobrać listy plików.'}
            </p>
          ) : null}

          <section className="overflow-hidden rounded-[10px] border border-slate-200 bg-white">
            <div className="hidden grid-cols-[5rem_2fr_1fr_1fr_16rem] gap-8 border-b border-slate-200 px-6 py-4 text-sm font-medium text-slate-500 xl:grid">
              <span>Podgląd</span>
              <span>Nazwa</span>
              <span>Dodane przez</span>
              <span>Data dodania</span>
              <span>Akcje</span>
            </div>

            {isLoading ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500 animate-pulse">
                Ładowanie plików…
              </div>
            ) : visibleFiles.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <DocumentTextIcon className="mb-3 h-12 w-12 text-slate-400" />
                <h3 className="text-lg font-semibold text-slate-800">Brak plików w projekcie</h3>
                <p className="mt-1 text-sm text-slate-500">Dodaj pierwszy plik albo zmień filtry.</p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {visibleFiles.map((file) => (
                  <ProjectFileRow
                    key={file.id}
                    file={file}
                    authorLabel={resolveAuthor(file.authorId)}
                    currentUserId={currentUserId}
                    canManage={canManageFile(file, currentUserId, isAdmin)}
                    isBusy={busyFileId === file.id || deleteMutation.isPending || isUploading}
                    onOpen={(f) => void openFile(f)}
                    onDownload={(f) => void handleDownload(f)}
                    onEdit={setEditingFile}
                    onDelete={handleDelete}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>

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
  );
};

export default ProjectFilesPage;
