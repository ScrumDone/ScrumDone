import React, { useEffect, useState } from 'react';
import {
  ArrowDownTrayIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  PhotoIcon,
  TableCellsIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import FileLabelChip from './FileLabelChip';
import { downloadFile } from '../../api/files';
import {
  formatFileSize,
  getFileExtension,
  isImageExtension,
} from '../../constants/files';
import type { FileDto } from '../../types/file';

export type ProjectFileRowProps = {
  file: FileDto;
  authorLabel: string;
  currentUserId: string | null;
  canManage?: boolean;
  isBusy?: boolean;
  onOpen: (file: FileDto) => void;
  onDownload: (file: FileDto) => void;
  onEdit?: (file: FileDto) => void;
  onDelete: (file: FileDto) => void;
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function TypeIcon({ name }: { name: string }) {
  const ext = getFileExtension(name);
  if (isImageExtension(ext)) return <PhotoIcon className="h-7 w-7 text-slate-500" />;
  if (['xls', 'xlsx', 'csv'].includes(ext)) {
    return <TableCellsIcon className="h-7 w-7 text-slate-500" />;
  }
  return <DocumentTextIcon className="h-7 w-7 text-slate-500" />;
}

const ProjectFileRow: React.FC<ProjectFileRowProps> = ({
  file,
  authorLabel,
  currentUserId,
  canManage,
  isBusy = false,
  onOpen,
  onDownload,
  onEdit,
  onDelete,
}) => {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const isOwner = Boolean(currentUserId && file.authorId === currentUserId);
  const canEdit = canManage ?? isOwner;
  const isImage = isImageExtension(getFileExtension(file.name));

  useEffect(() => {
    if (!isImage) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    void (async () => {
      try {
        const { blob } = await downloadFile(file.id, file.name);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setThumbUrl(objectUrl);
      } catch {
        // ikona jako fallback
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setThumbUrl(null);
    };
  }, [file.id, file.name, isImage]);

  return (
    <li className="flex flex-col gap-4 px-6 py-5 transition-colors hover:bg-slate-50/50 xl:grid xl:grid-cols-[5rem_2fr_1fr_1fr_16rem] xl:items-center xl:gap-8">
      <div className="flex items-center">
        <button
          type="button"
          onClick={() => onOpen(file)}
          disabled={isBusy}
          className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[4px] border border-slate-300 bg-white transition hover:scale-105 hover:border-scrumdone-blue-main active:scale-95 disabled:opacity-60"
        >
          {isImage && thumbUrl ? (
            <img src={thumbUrl} alt={file.name} className="h-full w-full object-cover" />
          ) : (
            <TypeIcon name={file.name} />
          )}
        </button>
      </div>

      <div className="flex min-w-0 flex-col justify-center">
        <button
          type="button"
          onClick={() => onOpen(file)}
          disabled={isBusy}
          className="truncate pr-4 text-left font-segoe-ui text-sm font-medium text-black hover:text-scrumdone-blue-main disabled:opacity-60"
        >
          {file.name}
        </button>
        <p className="mt-1 text-xs text-slate-500">
          {formatFileSize(file.sizeBytes)}
          {file.isPublic ? '' : ' · Prywatny'}
          {file.assignmentId ? ' · Zadanie' : ''}
        </p>
        {file.description ? <p className="mt-1 truncate text-xs text-slate-600">{file.description}</p> : null}
        {file.labels?.length ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {file.labels.map((label) => (
              <FileLabelChip key={label.id} label={label} />
            ))}
          </div>
        ) : null}
      </div>

      <div className="text-sm text-black">{authorLabel}</div>
      <div className="text-sm text-slate-700">{formatDate(file.createdAt)}</div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onDownload(file)}
          disabled={isBusy}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-black transition-colors hover:border-scrumdone-blue-main hover:text-scrumdone-blue-main disabled:opacity-60"
        >
          <ArrowDownTrayIcon className="h-4 w-4" />
          Pobierz
        </button>
        {canEdit && onEdit ? (
          <button
            type="button"
            onClick={() => onEdit(file)}
            disabled={isBusy}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-black hover:border-scrumdone-blue-main hover:text-scrumdone-blue-main disabled:opacity-60"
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
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-black hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
          >
            <TrashIcon className="h-4 w-4" />
            Usuń
          </button>
        ) : null}
      </div>
    </li>
  );
};

export default ProjectFileRow;
