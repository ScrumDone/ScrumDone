import React from 'react';
import {
  ArchiveBoxIcon,
  BuildingOffice2Icon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import Avatar from '../common/Avatar';
import ProjectColorPicker from './ProjectColorPicker';
import ProjectLabelsEditor from './ProjectLabelsEditor';
import type { ProjectMethodology } from './ProjectMethodologyChangeDialog';
import { getEnterToSubmitProps } from '../../utils/enterToSubmit';
import { getDateRangeError } from '../../utils/dateRange';

export type TeamMemberOption = {
  id: string;
  fullName: string;
  initials: string;
  email: string;
};

export type EditProjectDraft = {
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  memberIds: string[];
  hexColor: string | null;
};

type ProjectEditModalProps = {
  isOpen: boolean;
  projectId: string;
  draft: EditProjectDraft;
  members: TeamMemberOption[];
  isActive: boolean;
  onClose: () => void;
  onSave: () => void;
  onChangeClient: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onDraftChange: (updater: (prev: EditProjectDraft) => EditProjectDraft) => void;
  onToggleMember: (memberId: string) => void;
  methodology: ProjectMethodology;
  onMethodologyChange: (mode: ProjectMethodology) => void;
  isMethodologySaving?: boolean;
  isSaving?: boolean;
  isArchiving?: boolean;
  isDeleting?: boolean;
  errorMessage?: string | null;
};

const ProjectEditModal: React.FC<ProjectEditModalProps> = ({
  isOpen,
  projectId,
  draft,
  members,
  isActive,
  onClose,
  onSave,
  onChangeClient,
  onArchive,
  onDelete,
  onDraftChange,
  onToggleMember,
  methodology,
  onMethodologyChange,
  isMethodologySaving = false,
  isSaving = false,
  isArchiving = false,
  isDeleting = false,
  errorMessage = null,
}) => {
  const isBusy = isSaving || isArchiving || isDeleting || isMethodologySaving;

  const methodologyButtonClass = (isSelected: boolean) =>
    `flex-1 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
      isSelected ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-700 hover:text-slate-900'
    }`;
  if (!isOpen) {
    return null;
  }

  // Enter zatwierdza popup tak jak przycisk (warunek = !disabled przycisku).
  const dateRangeError = getDateRangeError(draft.startDate, draft.endDate, { allowSameDay: true });
  const canSave = !isBusy && Boolean(draft.name.trim()) && !dateRangeError;
  const enterToSubmit = getEnterToSubmitProps(onSave, canSave);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 px-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-190 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg"
        onClick={(event) => event.stopPropagation()}
        {...enterToSubmit}
      >
        <div className="flex items-start justify-between  px-6 pb-4 pt-8">
          <div>
            <h2 className="font-segoe-ui text-[18px] leading-4.5 mb-2 tracking-[-0.44px] font-semibold text-slate-900">Edycja projektu</h2>
            <p className="font-segoe-ui text-sm leading-5 tracking-[-0.15px] text-slate-500">Zarządzaj ustawieniami i zespołem projektu</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Zamknij okno edycji projektu"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {errorMessage ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {errorMessage}
            </div>
          ) : null}

          <div>
            <label className="mb-2 block font-segoe-ui text-sm leading-3.5 tracking-[-0.15px] font-medium text-slate-700" htmlFor="project-name-input">
              Nazwa projektu
            </label>
            <input
              id="project-name-input"
              type="text"
              value={draft.name}
              onChange={(event) => onDraftChange((prev) => ({ ...prev, name: event.target.value }))}
              disabled={isBusy}
              className="w-full rounded-lg border border-slate-100 bg-slate-100 px-3 py-2.5 font-segoe-ui text-sm text-slate-500 tracking-[-0.15px] outline-none transition-colors focus:border-scrumdone-blue-main disabled:opacity-60"
            />
          </div>

          <div>
            <label className="mb-2 block font-segoe-ui text-sm leading-3.5 tracking-[-0.15px] font-medium text-slate-700" htmlFor="project-description-input">
              Opis projektu
            </label>
            <textarea
              id="project-description-input"
              value={draft.description}
              onChange={(event) => onDraftChange((prev) => ({ ...prev, description: event.target.value }))}
              rows={3}
              disabled={isBusy}
              className="w-full resize-none rounded-lg border border-slate-100 bg-slate-100 px-3 py-2.5 font-segoe-ui text-sm text-slate-500 tracking-[-0.15px] outline-none transition-colors focus:border-scrumdone-blue-main disabled:opacity-60"
            />
          </div>

          <div>
            <div className="mb-2 block font-segoe-ui text-sm leading-3.5 tracking-[-0.15px] font-medium text-slate-700">
              Metodyka
            </div>
            <div className="inline-flex w-full gap-1 rounded-[10px] bg-slate-100 p-1 sm:max-w-xs" role="group" aria-label="Metodyka projektu">
              <button
                type="button"
                onClick={() => onMethodologyChange('kanban')}
                disabled={isBusy}
                aria-pressed={methodology === 'kanban'}
                className={methodologyButtonClass(methodology === 'kanban')}
              >
                Kanban
              </button>
              <button
                type="button"
                onClick={() => onMethodologyChange('scrum')}
                disabled={isBusy}
                aria-pressed={methodology === 'scrum'}
                className={methodologyButtonClass(methodology === 'scrum')}
              >
                Scrum
              </button>
            </div>
          </div>

          <ProjectColorPicker
            value={draft.hexColor}
            onChange={(hexColor) => onDraftChange((prev) => ({ ...prev, hexColor }))}
            disabled={isBusy}
          />

          <ProjectLabelsEditor projectId={projectId} disabled={isBusy} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-2 block font-segoe-ui text-sm leading-3.5 tracking-[-0.15px] font-medium text-slate-700" htmlFor="project-start-date-input">
                Data rozpoczęcia
              </label>
              <input
                id="project-start-date-input"
                type="text"
                value={draft.startDate}
                onChange={(event) => onDraftChange((prev) => ({ ...prev, startDate: event.target.value }))}
                disabled={isBusy}
                className="w-full rounded-lg border border-slate-100 bg-slate-100 px-3 py-2.5 font-segoe-ui text-sm text-slate-500 tracking-[-0.15px] outline-none transition-colors focus:border-scrumdone-blue-main disabled:opacity-60"
              />
            </div>

            <div>
              <label className="mb-2 block font-segoe-ui text-sm leading-3.5 tracking-[-0.15px] font-medium text-slate-700" htmlFor="project-end-date-input">
                Data zakończenia
              </label>
              <input
                id="project-end-date-input"
                type="text"
                value={draft.endDate}
                onChange={(event) => onDraftChange((prev) => ({ ...prev, endDate: event.target.value }))}
                disabled={isBusy}
                aria-invalid={dateRangeError ? true : undefined}
                aria-describedby={dateRangeError ? 'edit-project-date-error' : undefined}
                className="w-full rounded-lg border border-slate-100 bg-slate-100 px-3 py-2.5 font-segoe-ui text-sm text-slate-500 tracking-[-0.15px] outline-none transition-colors focus:border-scrumdone-blue-main disabled:opacity-60"
              />
            </div>
          </div>
          {dateRangeError ? <p id="edit-project-date-error" role="alert" className="-mt-3 font-segoe-ui text-sm text-red-600">{dateRangeError}</p> : null}

          <div>
            <h3 className="mb-2 block font-segoe-ui text-sm leading-3.5 tracking-[-0.15px] font-medium text-slate-800">Członkowie zespołu</h3>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="max-h-60 overflow-y-auto pr-1">
                {members.length === 0 ? (
                  <p className="px-2 py-3 text-sm text-slate-500">Brak użytkowników do wyboru.</p>
                ) : null}
                {members.map((member) => {
                  const isChecked = draft.memberIds.includes(member.id);

                  return (
                    <label key={member.id} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
                      <div className="flex items-center gap-3">
                        <Avatar initials={member.initials} size="md" />
                        <div>
                          <p className="font-segoe-ui text-sm tracking-[-0.15px] font-medium text-slate-900">{member.fullName}</p>
                          <p className="font-segoe-ui text-[12px] leading-4 text-slate-400">{member.email}</p>
                        </div>
                      </div>

                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => onToggleMember(member.id)}
                        disabled={isBusy}
                        className="h-4 w-4 rounded border-slate-300 accent-slate-900 disabled:opacity-60"
                        aria-label={`Wybierz ${member.fullName}`}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h3 className="mb-3 block font-segoe-ui text-[15px] font-medium text-slate-800">Akcje projektu</h3>

            <div className="space-y-2">
              <button
                type="button"
                onClick={onChangeClient}
                disabled={isBusy}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-segoe-ui text-lg font-medium text-[#2563EB] transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                <BuildingOffice2Icon className="h-4 w-4" />
                <span className="text-sm tracking-[-0.15px] leading-5">Zmień klienta</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const projectName = draft.name.trim() || 'ten projekt';
                  const message = isActive
                    ? `Czy na pewno chcesz zarchiwizować projekt „${projectName}"? Projekt zniknie z listy aktywnych.`
                    : `Czy na pewno chcesz przywrócić projekt „${projectName}" z archiwum?`;

                  if (window.confirm(message)) {
                    onArchive();
                  }
                }}
                disabled={isBusy}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 font-segoe-ui text-lg font-medium text-[#7C3AED] transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                <ArchiveBoxIcon className="h-4 w-4" />
                <span className="text-sm tracking-[-0.15px] leading-5">
                  {isArchiving
                    ? (isActive ? 'Archiwizowanie…' : 'Przywracanie…')
                    : (isActive ? 'Archiwizuj projekt' : 'Przywróć z archiwum')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const projectName = draft.name.trim() || 'ten projekt';
                  if (window.confirm(`Czy na pewno chcesz usunąć projekt „${projectName}"? Ta akcja jest nieodwracalna.`)) {
                    onDelete();
                  }
                }}
                disabled={isBusy}
                className="flex w-full items-center gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 font-segoe-ui text-lg font-medium text-[#DC2626] transition-colors hover:bg-red-100 disabled:opacity-60"
              >
                <TrashIcon className="h-4 w-4" />
                <span className="text-sm tracking-[-0.15px] leading-5">
                  {isDeleting ? 'Usuwanie…' : 'Usuń projekt'}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 font-segoe-ui text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Anuluj
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={!canSave}
            className="rounded-lg bg-scrumdone-blue-main px-4 py-2 font-segoe-ui text-sm font-medium text-white hover:bg-[#00A0DD] disabled:opacity-50"
          >
            {isSaving ? 'Zapisywanie…' : 'Zapisz zmiany'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProjectEditModal;
