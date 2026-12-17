import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownTrayIcon,
  ChevronDownIcon,
  DocumentTextIcon,
  PhotoIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { downloadFile, triggerBrowserDownload } from '../../api/files';
import { ApiError } from '../../api/client';
import {
  formatFileSize,
  getFileExtension,
  isImageExtension,
  isPdfExtension,
  MAX_FILE_SIZE_BYTES,
  validateUploadFile,
} from '../../constants/files';
import { useAssignmentFiles } from '../../hooks/files/useFiles';
import { useFileUpload } from '../../hooks/files/useFileUpload';
import { useDeleteFile } from '../../hooks/files/useDeleteFile';
import { useCurrentUser } from '../../hooks/users/useCurrentUser';
import { useUsers } from '../../hooks/users/useUsers';
import type { FileDto } from '../../types/file';
import ImagePreviewModal from '../files/ImagePreviewModal';

interface TaskAttachmentsProps {
  assignmentId: string;
}

type ImagePreviewState = {
  url: string;
  name: string;
  description: string;
};

function formatAttachmentDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function AttachmentTypeIcon({ name }: { name: string }) {
  const extension = getFileExtension(name);
  if (isImageExtension(extension)) {
    return <PhotoIcon className="h-8 w-8 text-slate-500" />;
  }
  return <DocumentTextIcon className="h-8 w-8 text-slate-500" />;
}

export const TaskAttachments: React.FC<TaskAttachmentsProps> = ({ assignmentId }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImagePreviewState | null>(null);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const previewUrlRef = useRef<string | null>(null);

  const { data, isLoading, isError, error: listError } = useAssignmentFiles(assignmentId);
  const { upload, cancel, progress, isUploading, error: uploadError, retry } = useFileUpload();
  const deleteMutation = useDeleteFile();
  const { currentUserId } = useCurrentUser();
  const { data: usersPage } = useUsers(1, 100);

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
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const closePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreview(null);
  }, []);

  const resolveAuthorLabel = useCallback(
    (authorId: string) => {
      if (currentUserId && authorId === currentUserId) return 'Ty';
      return authorNameById.get(authorId) ?? 'Użytkownik';
    },
    [authorNameById, currentUserId],
  );

  const handleSelectedFiles = useCallback(
    async (fileList: FileList | File[]) => {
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
          await upload({ file, assignmentId });
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          const apiMessage =
            err instanceof ApiError ? err.message : 'Nie udało się wgrać pliku.';
          setActionError(apiMessage);
          return;
        }
      }
    },
    [assignmentId, upload],
  );

  const onInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { files: selected } = event.target;
    if (selected?.length) {
      void handleSelectedFiles(selected);
    }
    event.target.value = '';
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (event.dataTransfer.files?.length) {
      void handleSelectedFiles(event.dataTransfer.files);
    }
  };

  const openOrDownload = async (file: FileDto) => {
    setActionError(null);
    setBusyFileId(file.id);
    try {
      const { blob, filename } = await downloadFile(file.id, file.name);
      const extension = getFileExtension(filename);

      if (isImageExtension(extension)) {
        if (previewUrlRef.current) {
          URL.revokeObjectURL(previewUrlRef.current);
        }
        const url = URL.createObjectURL(blob);
        previewUrlRef.current = url;
        setPreview({
          url,
          name: filename,
          description: `${formatFileSize(file.sizeBytes)} · ${formatAttachmentDate(file.createdAt)} · ${resolveAuthorLabel(file.authorId)}`,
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
      const apiMessage =
        err instanceof ApiError
          ? err.status === 404
            ? 'Brak dostępu do pliku albo plik nie istnieje.'
            : err.message
          : 'Nie udało się pobrać pliku.';
      setActionError(apiMessage);
    } finally {
      setBusyFileId(null);
    }
  };

  const handleDelete = (file: FileDto) => {
    if (!window.confirm(`Usunąć plik „${file.name}”?`)) return;

    setActionError(null);
    deleteMutation.mutate(file.id, {
      onError: (err) => {
        setActionError(err.message || 'Nie udało się usunąć pliku.');
      },
    });
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-6 flex items-center justify-between gap-3">
        <button
          type="button"
          className="flex items-baseline gap-2 text-left"
          onClick={() => setIsCollapsed((prev) => !prev)}
          aria-expanded={!isCollapsed}
        >
          <div className="relative top-[5px]">
            <ChevronDownIcon
              className={`h-5 w-5 text-black stroke-[2.5] transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
            />
          </div>
          <h2 className="text-[20px] leading-[30px] font-medium text-black">Załączniki</h2>
          <span className="text-[15px] text-slate-400 font-medium">({files.length})</span>
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading || !assignmentId}
          className="inline-flex items-center gap-1.5 rounded-lg bg-scrumdone-blue-main px-3 py-2 text-sm font-medium text-white transition hover:bg-[#00A0DD] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <PlusIcon className="h-4 w-4" />
          Dodaj plik
        </button>
      </div>

      {!isCollapsed ? (
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            multiple
            onChange={onInputChange}
          />

          <div
            onDragEnter={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              if (event.currentTarget.contains(event.relatedTarget as Node)) return;
              setIsDragging(false);
            }}
            onDrop={onDrop}
            className={`rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
              isDragging
                ? 'border-scrumdone-blue-main bg-scrumdone-blue-200/40'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <p className="text-sm font-medium text-slate-700">
              Przeciągnij pliki tutaj albo użyj „Dodaj plik”
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Maks. {MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB na plik
            </p>
          </div>

          {isUploading ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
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
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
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

          {validationError ? (
            <p className="text-sm text-red-600">{validationError}</p>
          ) : null}
          {actionError ? <p className="text-sm text-red-600">{actionError}</p> : null}
          {isError ? (
            <p className="text-sm text-red-600">
              {listError?.message || 'Nie udało się pobrać listy załączników.'}
            </p>
          ) : null}

          {isLoading ? (
            <p className="text-sm text-slate-500 animate-pulse">Ładowanie załączników…</p>
          ) : files.length === 0 ? (
            <p className="text-sm text-slate-500">Brak załączników w tym zadaniu.</p>
          ) : (
            <ul className="flex flex-wrap gap-4">
              {files.map((file) => {
                const isOwner = Boolean(currentUserId && file.authorId === currentUserId);
                const isBusy = busyFileId === file.id || deleteMutation.isPending;

                return (
                  <li key={file.id} className="group w-40">
                    <button
                      type="button"
                      onClick={() => void openOrDownload(file)}
                      disabled={isBusy}
                      className="mb-2 flex h-28 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 px-2 transition hover:border-scrumdone-blue-main hover:bg-white disabled:opacity-60"
                    >
                      <AttachmentTypeIcon name={file.name} />
                      <span className="w-full truncate text-center text-[11px] font-medium text-slate-600">
                        {file.name}
                      </span>
                    </button>

                    <div className="space-y-0.5 px-0.5">
                      <p className="truncate text-[11px] text-slate-500">
                        {formatFileSize(file.sizeBytes)} · {resolveAuthorLabel(file.authorId)}
                      </p>
                      <p className="text-[11px] text-slate-400">{formatAttachmentDate(file.createdAt)}</p>
                    </div>

                    <div className="mt-2 flex items-center gap-1">
                      <button
                        type="button"
                        title="Pobierz"
                        onClick={() => void openOrDownload(file)}
                        disabled={isBusy}
                        className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
                      >
                        <ArrowDownTrayIcon className="h-4 w-4" />
                      </button>
                      {isOwner ? (
                        <button
                          type="button"
                          title="Usuń"
                          onClick={() => handleDelete(file)}
                          disabled={isBusy}
                          className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      <ImagePreviewModal
        isOpen={Boolean(preview)}
        imageUrl={preview?.url ?? ''}
        imageAlt={preview?.name ?? ''}
        title={preview?.name ?? ''}
        description={preview?.description ?? ''}
        onClose={closePreview}
      />
    </section>
  );
};
