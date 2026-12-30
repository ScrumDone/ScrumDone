import React, { useMemo, useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import type { ContactPerson } from '../../types/contact';
import type { UserSummary } from '../../types/user';
import { ENTER_SUBMIT_OFF } from '../../utils/enterToSubmit';

type MeetingParticipantsPickerProps = {
  participants: string[];
  contacts: ContactPerson[];
  users: UserSummary[];
  isLoading?: boolean;
  onChange: (participants: string[]) => void;
  inputClassName: string;
};

type ParticipantOption = {
  key: string;
  name: string;
  hint: string | null;
};

const MeetingParticipantsPicker: React.FC<MeetingParticipantsPickerProps> = ({
  participants,
  contacts,
  users,
  isLoading = false,
  onChange,
  inputClassName,
}) => {
  const [search, setSearch] = useState('');

  const contactOptions = useMemo<ParticipantOption[]>(
    () =>
      contacts
        .filter((contact) => contact.name?.trim())
        .map((contact) => ({ key: `contact-${contact.id}`, name: contact.name!.trim(), hint: contact.role?.trim() || null })),
    [contacts],
  );

  const userOptions = useMemo<ParticipantOption[]>(
    () => users.filter((user) => user.name?.trim()).map((user) => ({ key: `user-${user.id}`, name: user.name.trim(), hint: null })),
    [users],
  );

  // Uczestnicy zapisani wcześniej, których nie ma już na listach (np. usunięty kontakt)
  const unknownParticipants = useMemo(() => {
    const knownNames = new Set([...contactOptions, ...userOptions].map((option) => option.name));
    return participants.filter((name) => !knownNames.has(name));
  }, [participants, contactOptions, userOptions]);

  const normalizedSearch = search.trim().toLowerCase();
  const matchesSearch = (option: ParticipantOption) => !normalizedSearch || option.name.toLowerCase().includes(normalizedSearch);

  const toggleParticipant = (name: string) => {
    onChange(
      participants.includes(name)
        ? participants.filter((participant) => participant !== name)
        : [...participants, name],
    );
  };

  const renderGroup = (label: string, options: ParticipantOption[], emptyLabel: string) => {
    const visibleOptions = options.filter(matchesSearch);

    return (
      <div>
        <p className="px-2 pb-1 pt-2 text-[12px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
        {visibleOptions.length === 0 && <p className="px-2 py-1 text-[13px] text-slate-500">{emptyLabel}</p>}
        {visibleOptions.map((option) => (
          <label
            key={option.key}
            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            <input
              type="checkbox"
              checked={participants.includes(option.name)}
              onChange={() => toggleParticipant(option.name)}
              className="h-4 w-4 accent-scrumdone-blue-main"
            />
            <span className="min-w-0 truncate">{option.name}</span>
            {option.hint && <span className="ml-auto shrink-0 text-[12px] text-slate-400">{option.hint}</span>}
          </label>
        ))}
      </div>
    );
  };

  return (
    <div>
      <p className="mb-2 block text-sm font-medium text-slate-900">Uczestnicy</p>

      {participants.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {participants.map((name) => (
            <span
              key={name}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[12px] font-medium ${
                unknownParticipants.includes(name)
                  ? 'border-slate-300 text-slate-500'
                  : 'border-scrumdone-blue-main text-scrumdone-blue-main'
              }`}
            >
              {name}
              <button
                type="button"
                onClick={() => toggleParticipant(name)}
                className="rounded hover:bg-slate-100"
                aria-label={`Usuń uczestnika ${name}`}
              >
                <XMarkIcon className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <input
        type="text"
        value={search}
        {...ENTER_SUBMIT_OFF}
        placeholder="Szukaj osoby..."
        onChange={(event) => setSearch(event.target.value)}
        className={inputClassName}
      />

      <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-200 p-1">
        {isLoading ? (
          <p className="px-2 py-2 text-[13px] text-slate-500 animate-pulse">Ładowanie osób...</p>
        ) : (
          <>
            {renderGroup('Osoby kontaktowe', contactOptions, 'Brak osób kontaktowych.')}
            {renderGroup('Zespół', userOptions, 'Brak użytkowników.')}
          </>
        )}
      </div>
    </div>
  );
};

export default MeetingParticipantsPicker;
