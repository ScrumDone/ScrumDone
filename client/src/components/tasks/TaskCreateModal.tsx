import React, { useRef, useState } from 'react';
import { XMarkIcon, MagnifyingGlassIcon, PaperClipIcon, ChevronDownIcon, TrashIcon } from '@heroicons/react/24/outline';
import Avatar from '../common/Avatar';
import { type PersonFilter } from '../common/PeopleFilter';
import { useStatuses, usePriorities, useCreateAssignment } from '../../hooks/assignments/useAssignments';
import { useQueryClient } from '@tanstack/react-query';
import type { CreateAssignmentDto } from '../../types/assignment';
import { useSprints } from '../../hooks/sprints/useSprints';
import { useProjectLabels } from '../../hooks/projects/useProjectLabels';
import { formatSprintDisplayName } from '../../utils/sprintDisplay';
import { LabelChip } from './LabelChip';
import {
  ASSIGNMENT_LABEL_LIMIT,
  ASSIGNMENT_LABEL_LIMIT_MESSAGE,
} from '../../utils/labelDisplay';
import { parseTimeEstimate, sanitizeTimeEstimateInput, TIME_ESTIMATE_MAX } from '../../utils/timeEstimate';
import { uploadFile } from '../../api/files';
import { ApiError } from '../../api/client';
import {
  ALLOWED_FILE_EXTENSIONS,
  formatFileSize,
  MAX_FILE_SIZE_BYTES,
  validateUploadFile,
} from '../../constants/files';
import { FILES_QUERY_KEY } from '../../hooks/files/useFiles';
import { ENTER_SUBMIT_OFF, getEnterToSubmitProps } from '../../utils/enterToSubmit';

//NOTE: Priorytety i statusy są pobierane dynamicznie z API bez mocku!!!!

type TaskCreateModalProps = {
  isOpen: boolean;
  onClose: () => void;
  teamMembers: PersonFilter[];
  projectId: string;
  defaultSprintId?: string | null;
};

const emptyFormData = (defaultSprintId = '') => ({
  name: '',
  description: '',
  statusId: '',
  priorityId: '',
  dueDate: '',
  assigneeIds: [] as string[],
  sprintId: defaultSprintId,
  labelIds: [] as string[],
  timeEstimate: '',
});

type PendingFile = {
  localId: string;
  file: File;
};

const FILE_ACCEPT = ALLOWED_FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',');

const TaskCreateModal: React.FC<TaskCreateModalProps> = ({
  isOpen,
  onClose,
  teamMembers,
  projectId,
  defaultSprintId = null,
}) => {
  const queryClient = useQueryClient();

  const { data: statuses } = useStatuses();
  const { data: priorities } = usePriorities();
  const { mutateAsync: createAssignment } = useCreateAssignment();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { data: sprintsData } = useSprints(projectId); 
  const sprints = sprintsData?.items || [];
  const {
    data: projectLabels = [],
    isLoading: isLabelsLoading,
    isError: isLabelsError,
  } = useProjectLabels(projectId);

  const [formData, setFormData] = useState(() => emptyFormData(defaultSprintId ?? ''));
  const [timeEstimateError, setTimeEstimateError] = useState<string | null>(null);
  const [labelError, setLabelError] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const openKey = isOpen ? (defaultSprintId ?? '') : null;
  const [lastOpenKey, setLastOpenKey] = useState<string | null>(null);

  if (openKey !== lastOpenKey) {
    setLastOpenKey(openKey);
    if (openKey !== null) {
      setFormData(emptyFormData(openKey));
      setTimeEstimateError(null);
      setLabelError(null);
      setPendingFiles([]);
      setFileError(null);
      setIsDragging(false);
      setIsSubmitting(false);
    }
  }

  if (!isOpen) return null;

  const stageSelectedFiles = (fileList: FileList | File[]) => {
    const selected = Array.from(fileList);
    if (selected.length === 0) return;

    const nextFiles: PendingFile[] = [];
    const errors: string[] = [];

    for (const file of selected) {
      const message = validateUploadFile(file);
      if (message) {
        errors.push(`${file.name}: ${message}`);
        continue;
      }
      nextFiles.push({
        localId: crypto.randomUUID(),
        file,
      });
    }

    if (nextFiles.length > 0) {
      setPendingFiles((prev) => [...prev, ...nextFiles]);
    }
    setFileError(errors.length > 0 ? errors.join(' ') : null);
  };

  const removePendingFile = (localId: string) => {
    setPendingFiles((prev) => prev.filter((item) => item.localId !== localId));
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    if (!formData.name.trim()) {
      alert('Nazwa zadania jest wymagana');
      return;
    }

    const timeEstimate = parseTimeEstimate(formData.timeEstimate);
    if (timeEstimate === 'invalid') {
      setTimeEstimateError('Podaj liczbę godzin, np. 4 lub 4h.');
      return;
    }
    if (timeEstimate != null && timeEstimate > TIME_ESTIMATE_MAX) {
      setTimeEstimateError(`Maksymalnie ${TIME_ESTIMATE_MAX}h.`);
      return;
    }
    setTimeEstimateError(null);

    if (formData.labelIds.length > ASSIGNMENT_LABEL_LIMIT) {
      setLabelError(ASSIGNMENT_LABEL_LIMIT_MESSAGE);
      return;
    }

    // 1. Tworzymy obiekt z polami wymaganymi przez API
    const payload: CreateAssignmentDto = {
      name: formData.name,
      projectId: projectId,
      statusId: formData.statusId || statuses?.[0]?.id || '',
      priorityId: formData.priorityId || priorities?.[0]?.id || '',
    };

    // 2. Dodajemy pola opcjonalne tylko, jeśli mają wartość
    if (formData.description) {
      payload.description = formData.description;
    }

    if (formData.dueDate) {
      payload.dueDate = formData.dueDate;
    }

    if (formData.assigneeIds.length > 0) {
      payload.assigneeIds = formData.assigneeIds;
    }

    if (formData.sprintId) {
      payload.sprintId = formData.sprintId;
    }

    if (formData.labelIds.length > 0) {
      payload.labelIds = formData.labelIds;
    }

    if (timeEstimate != null) {
      payload.timeEstimate = timeEstimate;
    }

    const filesToUpload = [...pendingFiles];
    setIsSubmitting(true);

    try {
      const created = await createAssignment(payload);
      await queryClient.invalidateQueries({ queryKey: ['assignments'] });

      const failedNames: string[] = [];
      for (const item of filesToUpload) {
        try {
          await uploadFile({ file: item.file, assignmentId: created.id });
        } catch (error) {
          console.error('Błąd dodawania załącznika:', error);
          failedNames.push(item.file.name);
        }
      }

      if (filesToUpload.length > 0) {
        await queryClient.invalidateQueries({ queryKey: FILES_QUERY_KEY });
      }

      onClose();

      if (failedNames.length > 0) {
        alert(
          `Zadanie zostało utworzone, ale nie udało się dodać plików: ${failedNames.join(', ')}. Możesz dodać je na stronie zadania.`,
        );
      }
    } catch (error) {
      console.error('Błąd tworzenia zadania:', error);
      alert(
        error instanceof ApiError
          ? error.message || 'Wystąpił błąd podczas tworzenia zadania.'
          : 'Wystąpił błąd podczas tworzenia zadania.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleAssignee = (memberId: string) => {
  setFormData(prev => {
    const isAlreadyAssigned = prev.assigneeIds.includes(memberId);
    return {
      ...prev,
      assigneeIds: isAlreadyAssigned 
        ? prev.assigneeIds.filter(id => id !== memberId) // Usuń, jeśli już jest
        : [...prev.assigneeIds, memberId] // Dodaj, jeśli nie ma
    };
  });
};

  const toggleLabel = (labelId: string) => {
    setFormData((prev) => {
      const isSelected = prev.labelIds.includes(labelId);
      if (!isSelected && prev.labelIds.length >= ASSIGNMENT_LABEL_LIMIT) {
        setLabelError(ASSIGNMENT_LABEL_LIMIT_MESSAGE);
        return prev;
      }

      setLabelError(null);
      return {
        ...prev,
        labelIds: isSelected
          ? prev.labelIds.filter((id) => id !== labelId)
          : [...prev.labelIds, labelId],
      };
    });
  };

  const selectedLabels = projectLabels.filter((label) => formData.labelIds.includes(label.id));

  // Enter zatwierdza popup tak jak przycisk (warunek = !disabled przycisku).
  const enterToSubmit = getEnterToSubmitProps(() => void handleSubmit(), !isSubmitting);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 font-segoe-ui">
      <div 
        className="relative flex h-full max-h-[686px] w-full max-w-[600px] flex-col overflow-hidden rounded-[12px] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        {...enterToSubmit}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-8 pt-6">
          <div>
            <h2 className="text-[20px] font-semibold text-slate-900">Nowe zadanie</h2>
            <p className="text-[14px] text-slate-500">Utwórz nowe zadanie w projekcie</p>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-8 py-6 space-y-5 custom-scrollbar">
          {/* Tytuł */}
          <div>
            <label className="mb-2 block text-[14px] font-medium text-slate-900">Tytuł zadania</label>
            <input
              type="text"
              placeholder="Wpisz tytuł zadania"
              className="w-full rounded-[8px] border-none bg-[#F5F6F8] px-4 py-2.5 text-[14px] placeholder:text-slate-400 focus:ring-2 focus:ring-scrumdone-blue-main outline-none"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />
          </div>

          {/* Opis */}
          <div>
            <label className="mb-2 block text-[14px] font-medium text-slate-900">Opis (opcjonalnie)</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Wpisz opis zadania"
              rows={3}
              className="w-full resize-none rounded-[8px] border-none bg-[#F5F6F8] px-4 py-2.5 text-[14px] placeholder:text-slate-400 focus:ring-2 focus:ring-scrumdone-blue-main outline-none"
            />
          </div>

          {/* Przypisani użytkownicy */}
          <div>
            <label className="mb-2 block text-[14px] font-medium text-slate-900">Przypisani użytkownicy</label>
            <div className="rounded-[8px] border border-slate-200 p-1">
              <div className="relative mb-2">
                <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  {...ENTER_SUBMIT_OFF}
                  placeholder="Szukaj osoby..."
                  className="w-full rounded-[6px] bg-[#F5F6F8] py-2 pl-9 pr-4 text-[13px] outline-none"
                />
              </div>
              <div className="max-h-36 overflow-y-auto px-2 space-y-1">
                {teamMembers.map((member) => (
                  <label key={member.id} className="flex cursor-pointer items-center gap-3 rounded-md py-1.5 hover:bg-slate-50">
                    <input 
                      type="checkbox" 
                      className="h-4 w-4 rounded border-slate-300 text-scrumdone-blue-main focus:ring-scrumdone-blue-main" 
                      checked={formData.assigneeIds.includes(member.id)}
                      onChange={() => toggleAssignee(member.id)}
                    />
                    <Avatar initials={member.initials} size="xs" bgClassName="bg-[#00BFFF]" textClassName="text-white" />
                    <span className="text-[14px] text-slate-700">{member.fullName}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Status i Priorytet */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-2 block text-[14px] font-medium text-slate-900">Status</label>
              <div className="relative">
                <select 
                value={formData.statusId}
                onChange={(e) => setFormData({ ...formData, statusId: e.target.value })}
                className="w-full appearance-none rounded-[8px] border-none bg-[#F5F6F8] px-4 py-2.5 text-[14px] outline-none focus:ring-2 focus:ring-scrumdone-blue-main">
                <option value="">Wybierz status</option>
                {statuses?.map((s) => (
                  <option key={s.id} value={s.id}>{s.name ?? "---"}</option>
                ))}
              </select>
                <ChevronDownIcon className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>
            </div>
            <div>
              <label className="mb-2 block text-[14px] font-medium text-slate-900">Priorytet</label>
              <div className="relative">
                <select 
                  value={formData.priorityId}
                  onChange={(e) => setFormData({ ...formData, priorityId: e.target.value })}
                  className="w-full appearance-none rounded-[8px] border-none bg-[#F5F6F8] px-4 py-2.5 text-[14px] outline-none focus:ring-2 focus:ring-scrumdone-blue-main">
                  <option value="">Wybierz priorytet</option>
                  {priorities?.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <ChevronDownIcon className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Etykiety projektu */}
          <div>
            <label className="mb-2 block text-[14px] font-medium text-slate-900">Etykiety (opcjonalnie)</label>
            {selectedLabels.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {selectedLabels.map((label) => (
                  <LabelChip
                    key={label.id}
                    name={label.name}
                    hexColor={label.hexColor}
                    onRemove={() => toggleLabel(label.id)}
                  />
                ))}
              </div>
            ) : null}
            <div className="rounded-[8px] border border-slate-200 p-1">
              <div className="max-h-36 overflow-y-auto px-2 space-y-1">
                {isLabelsLoading ? (
                  <p className="px-1 py-2 text-[13px] text-slate-400">Ładowanie etykiet...</p>
                ) : isLabelsError ? (
                  <p className="px-1 py-2 text-[13px] text-red-600">Nie udało się pobrać etykiet projektu.</p>
                ) : projectLabels.length === 0 ? (
                  <p className="px-1 py-2 text-[13px] text-slate-400">Brak etykiet w projekcie. Możesz je dodać na stronie zadania.</p>
                ) : (
                  projectLabels.map((label) => (
                    <label key={label.id} className="flex cursor-pointer items-center gap-3 rounded-md py-1.5 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300 text-scrumdone-blue-main focus:ring-scrumdone-blue-main"
                        checked={formData.labelIds.includes(label.id)}
                        onChange={() => toggleLabel(label.id)}
                      />
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: label.hexColor }}
                        aria-hidden="true"
                      />
                      <span className="text-[14px] text-slate-700">{label.name}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
            {labelError ? <p className="mt-1 text-xs text-red-600">{labelError}</p> : null}
          </div>

          {/* Deadline z walidacją i kalendarzem jak na obraz_2.png */}
          <div>
            <label className="mb-2 block text-[14px] font-medium text-slate-900">Deadline (opcjonalnie)</label>
            <div className="relative">
              <input
                type="date"
                value={formData.dueDate}
                onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                className="w-full rounded-[8px] border-none bg-[#F5F6F8] px-4 py-2.5 text-[14px] outline-none focus:ring-2 focus:ring-scrumdone-blue-main block custom-date-input"
              />
              {/* Notka: input[type="date"] sam wstawia ikonkę kalendarza z prawej strony i obsługuje dd.mm.rrrr */}
            </div>
          </div>

          {/* Estymata */}
          <div>
            <label className="mb-2 block text-[14px] font-medium text-slate-900">Czas estimacji (opcjonalnie)</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="np. 4h"
              value={formData.timeEstimate}
              onChange={(e) => {
                setFormData({ ...formData, timeEstimate: sanitizeTimeEstimateInput(e.target.value) });
                setTimeEstimateError(null);
              }}
              className="w-full rounded-[8px] border-none bg-[#F5F6F8] px-4 py-2.5 text-[14px] placeholder:text-slate-400 focus:ring-2 focus:ring-scrumdone-blue-main outline-none"
            />
            {timeEstimateError ? <p className="mt-1 text-xs text-red-600">{timeEstimateError}</p> : null}
          </div>

          {/* Załączniki */}
          <div>
            <label className="mb-2 block text-[14px] font-medium text-slate-900">Załączniki (opcjonalnie)</label>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              multiple
              accept={FILE_ACCEPT}
              disabled={isSubmitting}
              onChange={(event) => {
                if (event.target.files?.length) stageSelectedFiles(event.target.files);
                event.target.value = '';
              }}
            />
            <div
              onDragEnter={(event) => {
                event.preventDefault();
                if (!isSubmitting) setIsDragging(true);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                if (!isSubmitting) setIsDragging(true);
              }}
              onDragLeave={(event) => {
                event.preventDefault();
                if (event.currentTarget.contains(event.relatedTarget as Node)) return;
                setIsDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                if (isSubmitting) return;
                if (event.dataTransfer.files?.length) {
                  stageSelectedFiles(event.dataTransfer.files);
                }
              }}
              onClick={() => {
                if (!isSubmitting) fileInputRef.current?.click();
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (isSubmitting) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-[8px] border-2 border-dashed py-6 transition-colors ${
                isDragging
                  ? 'border-scrumdone-blue-main bg-scrumdone-blue-200/40'
                  : 'border-slate-200 bg-white hover:border-scrumdone-blue-main'
              } ${isSubmitting ? 'cursor-not-allowed opacity-60' : ''}`}
            >
              <PaperClipIcon className="mb-2 h-6 w-6 text-slate-400 rotate-45" />
              <p className="text-[13px] text-slate-600">Kliknij lub przeciągnij pliki tutaj</p>
              <p className="text-[11px] text-slate-400 text-center px-4">
                Maksymalny rozmiar: {MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB
              </p>
            </div>
            {pendingFiles.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {pendingFiles.map((item) => (
                  <li
                    key={item.localId}
                    className="flex items-center justify-between gap-3 rounded-[8px] bg-[#F5F6F8] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] text-slate-700">{item.file.name}</p>
                      <p className="text-[11px] text-slate-400">{formatFileSize(item.file.size)}</p>
                    </div>
                    <button
                      type="button"
                      title="Usuń plik"
                      disabled={isSubmitting}
                      onClick={(event) => {
                        event.stopPropagation();
                        removePendingFile(item.localId);
                      }}
                      className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-red-600 disabled:opacity-50"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {fileError ? <p className="mt-1 text-xs text-red-600">{fileError}</p> : null}
          </div>

          {/* Sprint z mockowymi danymi */}
          <div className="pb-4">
            <label className="mb-2 block text-[14px] font-medium text-slate-900">Sprint (opcjonalnie)</label>
            <div className="relative">
              <select 
                value={formData.sprintId}
                onChange={(e) => setFormData({ ...formData, sprintId: e.target.value })}
                className="w-full appearance-none rounded-[8px] border-none bg-[#F5F6F8] px-4 py-2.5 text-[14px] text-slate-700 outline-none focus:ring-2 focus:ring-scrumdone-blue-main">
                <option value="">Wybierz sprint</option>
                {sprints.map((sprint, index) => {
                  const label = formatSprintDisplayName(sprint);
                  const hasName = Boolean(sprint.name?.trim());
                  const start = sprint.startDate?.split('T')[0]?.replaceAll('-', '/');
                  const end = sprint.endDate?.split('T')[0]?.replaceAll('-', '/');
                  const dates = hasName && start && end ? `${start}-${end}` : '';
                  const nameWithCounter = `${index + 1}. ${label}`;
                  const rowLength = 68;
                  const paddedName = dates
                    ? nameWithCounter.padEnd(rowLength - dates.length, '\u00A0')
                    : nameWithCounter;

                  return (
                    <option key={sprint.id} value={sprint.id}>
                      {paddedName}{dates}
                    </option>
                  );
                })}
              </select>
              <ChevronDownIcon className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-8 py-4 bg-white">
          <button 
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-[8px] border border-slate-200 px-5 py-2 text-[14px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Anuluj
          </button>
          <button
            onClick={() => void handleSubmit()}
            disabled={isSubmitting}
            className="rounded-[8px] bg-scrumdone-blue-main px-5 py-2 text-[14px] font-medium text-white hover:bg-[#00A0DD] disabled:opacity-50"
          >
            {isSubmitting ? 'Tworzenie…' : 'Utwórz zadanie'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TaskCreateModal;
