import React, { useEffect, useRef, useState } from 'react';
import {
  XMarkIcon,
  ChevronDownIcon,
  ArrowUpTrayIcon,
} from '@heroicons/react/24/outline';
import { useProjects } from '../../hooks/projects/useProjects';
import { useFileLabels } from '../../hooks/files/useFileLabels';
import { MAX_FILE_SIZE_BYTES, validateUploadFile } from '../../constants/files';
import { useCurrentUser } from '../../hooks/users/useCurrentUser';
import { getFileUploadErrorMessage } from '../../lib/fileAccess';
import { getEnterToSubmitProps } from '../../utils/enterToSubmit';
import FileLabelsPicker from './FileLabelsPicker';

export type FileAddPayload = {
  file: File;
  projectId?: string;
  description?: string;
  isPublic?: boolean;
  labelIds?: string[];
};

type FileAddModalProps = {
  isOpen: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  /** Odrzucony Promise zostawia okno otwarte i pokazuje w nim błąd. */
  onSave: (payload: FileAddPayload) => Promise<void>;
};

const FileAddModal: React.FC<FileAddModalProps> = ({
  isOpen,
  isSubmitting = false,
  onClose,
  onSave,
}) => {
  const { currentUserId } = useCurrentUser();
  // Pliki do projektu dodają tylko jego członkowie, także admin i manager.
  const { data: projectsData } = useProjects(
    { page: 1, limit: 100, ...(currentUserId ? { userId: currentUserId } : {}) },
    { enabled: isOpen && Boolean(currentUserId) },
  );
  const { data: labels = [] } = useFileLabels(isOpen);
  const projects = projectsData?.items ?? [];

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [labelIds, setLabelIds] = useState<string[]>([]);
  const [isProjectDropdownOpen, setIsProjectDropdownOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const projectDropdownRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (projectDropdownRef.current && !projectDropdownRef.current.contains(target)) {
        setIsProjectDropdownOpen(false);
      }
    };

    if (isProjectDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isProjectDropdownOpen]);

  if (!isOpen) return null;

  const resetForm = () => {
    setSelectedFile(null);
    setProjectId('');
    setProjectName('');
    setDescription('');
    setIsPublic(true);
    setLabelIds([]);
    setError(null);
    setIsProjectDropdownOpen(false);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    onClose();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setSelectedFile(e.target.files[0]);
      setError(null);
    }
  };

  const handleSave = async () => {
    if (!selectedFile) {
      setError('Wybierz plik do dodania.');
      return;
    }

    const message = validateUploadFile(selectedFile);
    if (message) {
      setError(message);
      return;
    }

    setError(null);
    try {
      await onSave({
        file: selectedFile,
        ...(projectId ? { projectId } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        isPublic,
        ...(labelIds.length ? { labelIds } : {}),
      });
      resetForm();
    } catch (err) {
      setError(getFileUploadErrorMessage(err));
    }
  };

  const dropdownButtonClassName =
    'flex w-full items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-100 px-3 py-2 text-left text-[15px] outline-none transition-colors hover:border-slate-200 focus:border-scrumdone-blue-main';

  // Enter zatwierdza popup tak jak przycisk (warunek = !disabled przycisku).
  const enterToSubmit = getEnterToSubmitProps(() => void handleSave(), !isSubmitting);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4"
      onClick={handleClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-160 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg"
        onClick={(e) => e.stopPropagation()}
        {...enterToSubmit}
      >
        <div className="flex items-start justify-between px-6 pt-6">
          <div>
            <h2 className="font-segoe-ui text-[20px] font-semibold text-slate-900">Nowy plik</h2>
            <p className="text-sm text-slate-500">Dodaj nowy plik do systemu</p>
          </div>
          <button
            onClick={handleClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
            aria-label="Zamknij"
            type="button"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">Plik</label>
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              onChange={handleFileChange}
            />
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(event) => {
                if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                setIsDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                const dropped = event.dataTransfer.files[0];
                if (!dropped || isSubmitting) return;
                setSelectedFile(dropped);
                setError(null);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging ? 'border-scrumdone-blue-main bg-slate-50' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <ArrowUpTrayIcon className="mb-2 h-6 w-6 text-slate-400" />
              <p className="text-sm font-medium text-slate-600">
                {selectedFile
                  ? `Wybrany plik: ${selectedFile.name}`
                  : 'Kliknij lub przeciągnij plik tutaj'}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Maksymalny rozmiar: {MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB
              </p>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Projekt (opcjonalnie)
            </label>
            <div className="relative" ref={projectDropdownRef}>
              <button
                type="button"
                onClick={() => setIsProjectDropdownOpen((prev) => !prev)}
                className={dropdownButtonClassName}
              >
                <span className={`min-w-0 flex-1 whitespace-normal break-words ${projectName ? 'text-slate-900' : 'text-slate-400'}`}>
                  {projectName || 'Bez projektu (plik samodzielny)'}
                </span>
                <ChevronDownIcon
                  className={`h-4 w-4 text-slate-400 transition-transform ${
                    isProjectDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isProjectDropdownOpen ? (
                <div className="absolute left-0 top-full z-30 mt-2 max-h-48 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-md">
                  <button
                    type="button"
                    onClick={() => {
                      setProjectId('');
                      setProjectName('');
                      setIsProjectDropdownOpen(false);
                    }}
                    className="w-full rounded-lg px-3 py-2 text-left text-sm text-slate-900 transition-colors hover:bg-slate-100"
                  >
                    Bez projektu
                  </button>
                  {projects.length === 0 ? (
                    <p className="px-3 py-2 text-sm text-slate-500">Brak projektów do wyboru.</p>
                  ) : (
                    projects.map((project) => (
                      <button
                        key={project.id}
                        type="button"
                        onClick={() => {
                          setProjectId(project.id);
                          setProjectName(project.name);
                          setIsProjectDropdownOpen(false);
                        }}
                        className="w-full whitespace-normal break-words rounded-lg px-3 py-2 text-left text-sm text-slate-900 transition-colors hover:bg-slate-100"
                      >
                        {project.name}
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">Opis (opcjonalnie)</label>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              maxLength={500}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-scrumdone-blue-main"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
            Plik publiczny
          </label>

          <div>
            <p className="mb-2 text-sm font-medium text-slate-700">Etykiety</p>
            <FileLabelsPicker labels={labels} selectedIds={labelIds} onChange={setLabelIds} disabled={isSubmitting} />
          </div>

          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            Anuluj
          </button>
          <button
            type="button"
            onClick={() => {
              void handleSave();
            }}
            disabled={isSubmitting}
            className="cursor-pointer rounded-xl bg-scrumdone-blue-main px-5 py-2 text-sm font-medium text-white shadow-sm transition-all hover:bg-[#00A0DD] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Dodawanie…' : 'Dodaj plik'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FileAddModal;
