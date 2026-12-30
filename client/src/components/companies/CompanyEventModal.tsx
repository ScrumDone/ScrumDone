import React from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import type { ContactPerson } from '../../types/contact';
import type { UserSummary } from '../../types/user';
import { COOPERATION_EVENT_TYPES } from '../../constants/cooperationEventTypes';
import { DEFAULT_MEETING_TITLE } from '../../utils/meetingNote';
import { canSaveCompanyEventDraft, isMeetingEventDraft, type CompanyEventDraft } from '../../utils/companyEventDraft';
import MeetingParticipantsPicker from './MeetingParticipantsPicker';
import { companyModalOverlayClass, companyModalPanelClass } from './companyModalClasses';
import { getEnterToSubmitProps } from '../../utils/enterToSubmit';

type CompanyEventModalProps = {
  isOpen: boolean;
  mode: 'create' | 'edit';
  draft: CompanyEventDraft;
  // Wpis automatycznej zmiany (stara → nowa wartość) - typu nie da się zmienić
  isTypeLocked?: boolean;
  contacts: ContactPerson[];
  users: UserSummary[];
  isParticipantsLoading?: boolean;
  onClose: () => void;
  onSave: () => void;
  onDraftChange: (updater: (prev: CompanyEventDraft) => CompanyEventDraft) => void;
  isSaving?: boolean;
  errorMessage?: string | null;
};

const inputClassName =
  'w-full rounded-lg border border-slate-100 bg-slate-100 px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-scrumdone-blue-main';

const CompanyEventModal: React.FC<CompanyEventModalProps> = ({
  isOpen,
  mode,
  draft,
  isTypeLocked = false,
  contacts,
  users,
  isParticipantsLoading = false,
  onClose,
  onSave,
  onDraftChange,
  isSaving = false,
  errorMessage = null,
}) => {
  if (!isOpen) {
    return null;
  }

  const isMeeting = isMeetingEventDraft(draft);

  // Enter zatwierdza popup tak jak przycisk (warunek = !disabled przycisku).
  const enterToSubmit = getEnterToSubmitProps(onSave, !isSaving && canSaveCompanyEventDraft(draft));

  return (
    // z-[60]: okno otwiera się też nad modalem "Edytuj firmę" (z-50)
    <div className={`${companyModalOverlayClass} z-[60]`} onClick={onClose}>
      <div
        className={`${companyModalPanelClass} overflow-hidden`}
        onClick={(event) => event.stopPropagation()}
        {...enterToSubmit}
      >
        <div className="flex items-start justify-between px-6 pb-4 pt-8">
          <div>
            <h2 className="mb-1 text-[18px] font-semibold tracking-[-0.44px] text-slate-900">
              {mode === 'create' ? 'Dodaj wydarzenie do historii' : 'Edytuj wpis historii'}
            </h2>
            <p className="text-sm leading-5 tracking-[-0.15px] text-slate-500">
              {mode === 'create' ? 'Dodaj nowe wydarzenie do historii współpracy z firmą' : 'Zmień dane wpisu i kliknij Zapisz.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Zamknij okno wydarzenia"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {!isTypeLocked && (
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-900" htmlFor="company-event-type">
                Typ wydarzenia
              </label>
              <select
                id="company-event-type"
                value={draft.eventType}
                onChange={(event) => onDraftChange((prev) => ({ ...prev, eventType: event.target.value }))}
                className={inputClassName}
              >
                {COOPERATION_EVENT_TYPES.map((eventType) => (
                  <option key={eventType} value={eventType}>
                    {eventType}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-900" htmlFor="company-event-title">
              Tytuł
            </label>
            <input
              id="company-event-title"
              type="text"
              value={draft.title}
              placeholder={isMeeting ? DEFAULT_MEETING_TITLE : 'np. Podpisanie umowy na projekt X'}
              onChange={(event) => onDraftChange((prev) => ({ ...prev, title: event.target.value }))}
              className={inputClassName}
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-900" htmlFor="company-event-date">
              {isMeeting ? 'Data spotkania' : 'Data'}
            </label>
            <input
              id="company-event-date"
              type="date"
              value={draft.date}
              onChange={(event) => onDraftChange((prev) => ({ ...prev, date: event.target.value }))}
              className={inputClassName}
            />
          </div>

          {isMeeting && (
            <MeetingParticipantsPicker
              participants={draft.participants}
              contacts={contacts}
              users={users}
              isLoading={isParticipantsLoading}
              onChange={(participants) => onDraftChange((prev) => ({ ...prev, participants }))}
              inputClassName={inputClassName}
            />
          )}

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-900" htmlFor="company-event-description">
              {isMeeting ? 'Treść notatki' : <>Opis <span className="text-slate-500">(opcjonalnie)</span></>}
            </label>
            <textarea
              id="company-event-description"
              rows={isMeeting ? 5 : 3}
              value={draft.description}
              placeholder={isMeeting ? 'Ustalenia, kolejne kroki...' : 'Dodatkowe szczegóły...'}
              onChange={(event) => onDraftChange((prev) => ({ ...prev, description: event.target.value }))}
              className={`${inputClassName} resize-none`}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 [&>button]:shrink-0 [&>button]:whitespace-nowrap">
          {errorMessage && <p className="mr-auto min-w-0 flex-1 text-sm text-red-600">{errorMessage}</p>}
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Anuluj
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving || !canSaveCompanyEventDraft(draft)}
            className="rounded-lg bg-scrumdone-blue-main px-4 py-2 text-sm font-medium text-white hover:bg-[#00A0DD] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Zapisywanie…' : mode === 'create' ? 'Dodaj wydarzenie' : 'Zapisz'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CompanyEventModal;
