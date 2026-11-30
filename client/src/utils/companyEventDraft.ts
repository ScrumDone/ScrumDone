import type { CooperationLog, CooperationLogCreateDto, CooperationLogUpdateDto } from '../types/company';
import { COOPERATION_EVENT_TYPES } from '../constants/cooperationEventTypes';
import { companyLogEditDraftToUpdateDto, cooperationLogToEditDraft } from './cooperationLogDisplay';
import {
  MEETING_EVENT_TYPE,
  isMeetingLog,
  meetingLogToDraft,
  meetingNoteDraftToCreateDto,
  meetingNoteDraftToUpdateDto,
  type MeetingNoteDraft,
} from './meetingNote';

// Jeden formularz wydarzenia historii współpracy (dodawanie i edycja).
// Dla typu "Spotkanie" pole description jest treścią notatki, a participants - uczestnikami;
// zapis idzie wtedy przez helpery z meetingNote.ts, więc format w bazie się nie zmienia.
export type CompanyEventDraft = {
  eventType: string;
  title: string;
  date: string;
  description: string;
  participants: string[];
};

const todayIsoDate = () => new Date().toISOString().split('T')[0] ?? '';

export function createEmptyCompanyEventDraft(): CompanyEventDraft {
  return { eventType: COOPERATION_EVENT_TYPES[0], title: '', date: todayIsoDate(), description: '', participants: [] };
}

export const isMeetingEventDraft = (draft: CompanyEventDraft) => draft.eventType === MEETING_EVENT_TYPE;

export function canSaveCompanyEventDraft(draft: CompanyEventDraft): boolean {
  return isMeetingEventDraft(draft) ? Boolean(draft.date && draft.description.trim()) : Boolean(draft.title.trim());
}

export function cooperationLogToCompanyEventDraft(log: CooperationLog): CompanyEventDraft {
  if (isMeetingLog(log)) {
    const meeting = meetingLogToDraft(log);
    return {
      eventType: MEETING_EVENT_TYPE,
      title: meeting.title,
      date: meeting.date,
      description: meeting.content,
      participants: meeting.participants,
    };
  }

  return { ...cooperationLogToEditDraft(log), participants: [] };
}

const toMeetingNoteDraft = (draft: CompanyEventDraft): MeetingNoteDraft => ({
  title: draft.title,
  date: draft.date,
  participants: draft.participants,
  content: draft.description,
});

export function companyEventDraftToCreateDto(draft: CompanyEventDraft): CooperationLogCreateDto {
  if (isMeetingEventDraft(draft)) {
    return meetingNoteDraftToCreateDto(toMeetingNoteDraft(draft));
  }

  return {
    title: `[${draft.eventType}] ${draft.title.trim()}`,
    description: draft.description.trim() || null,
    newValue: draft.date || null,
    oldValue: null,
  };
}

export function companyEventDraftToUpdateDto(draft: CompanyEventDraft, originalLog: CooperationLog): CooperationLogUpdateDto {
  if (isMeetingEventDraft(draft)) {
    return meetingNoteDraftToUpdateDto(toMeetingNoteDraft(draft));
  }

  return companyLogEditDraftToUpdateDto(draft, originalLog);
}
