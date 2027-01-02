import type { EditProjectDraft } from '../components/projects/ProjectCreateModal';
import type { EditProjectDraft as ProjectEditDraft, TeamMemberOption } from '../components/projects/ProjectEditModal';
import { getInitialsFromName } from '../hooks/users/useCurrentUser';
import type { ProjectCreateDto, ProjectDetail, ProjectListItem, ProjectUpdateDto } from '../types/project';
import type { UserSummary } from '../types/user';

const emptyToNull = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export type ProjectCardViewModel = {
  id: string;
  name: string;
  hexColor: string;
  clientName: string;
  description: string;
  startDate: string;
  endDate: string;
  membersCount: number;
  progress: number;
  status: string;
};

export type ProjectTopBarViewModel = {
  id: string;
  name: string;
  clientName: string;
  description: string;
  startDate: string;
  endDate: string;
  membersCount: number;
};

export const formatProjectDateForDisplay = (dateValue: string | null): string => {
  if (!dateValue) {
    return '—';
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return dateValue;
  }

  const day = date.getDate();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();

  return `${day}.${month}.${year}`;
};

const toEditDateValue = (date: string | null): string => {
  const formatted = formatProjectDateForDisplay(date);
  return formatted === '—' ? '' : formatted;
};

const parseDisplayDateToIso = (value: string): string | null => {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const dottedMatch = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(trimmed);
  if (dottedMatch) {
    const day = Number(dottedMatch[1]);
    const month = Number(dottedMatch[2]);
    const year = Number(dottedMatch[3]);
    const date = new Date(year, month - 1, day);

    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  return trimmed;
};

export const mapUsersToTeamMemberOptions = (users: UserSummary[]): TeamMemberOption[] =>
  users.map((user) => ({
    id: user.id,
    fullName: user.name,
    initials: getInitialsFromName(user.name),
    email: '',
  }));

export const haveSameMemberIds = (currentIds: string[], nextIds: string[]): boolean => {
  if (currentIds.length !== nextIds.length) {
    return false;
  }

  const sortedCurrent = [...currentIds].sort();
  const sortedNext = [...nextIds].sort();

  return sortedCurrent.every((id, index) => id === sortedNext[index]);
};

export const toProjectUpdateDto = (draft: ProjectEditDraft): ProjectUpdateDto | null => {
  const name = draft.name.trim();
  if (!name) {
    return null;
  }

  return {
    name,
    description: draft.description.trim() || null,
    startDate: parseDisplayDateToIso(draft.startDate),
    expectedFinishDate: parseDisplayDateToIso(draft.endDate),
    // backend odrzuca pusty kolor, więc null = bez zmiany koloru
    ...(draft.hexColor ? { hexColor: draft.hexColor } : {}),
  };
};

export type ProjectStageCounts = {
  done: number;
  inProgress: number;
  blocked: number;
};

export const getProjectStageCounts = (project: ProjectListItem): ProjectStageCounts => {
  let done = 0;
  let blocked = 0;
  let inProgress = 0;

  for (const status of project.assignmentStatusCounts) {
    const name = status.statusName.toLowerCase();
    if (name === 'done') {
      done += status.count;
    } else if (name === 'blocked') {
      blocked += status.count;
    } else {
      inProgress += status.count;
    }
  }

  return { done, inProgress, blocked };
};

/** Zakończony = ma zadania i wszystkie są w Done. Nowe albo cofnięte zadanie znowu czyni go niezakończonym. */
export const isProjectFinished = (project: ProjectListItem): boolean =>
  project.assignmentCount > 0 && getProjectStageCounts(project).done === project.assignmentCount;

export const computeProjectProgress = (project: ProjectListItem): number => {
  if (project.assignmentCount === 0) {
    return 0;
  }

  const doneCount =
    project.assignmentStatusCounts.find((status) => status.statusName.toLowerCase() === 'done')?.count ?? 0;

  return Math.round((doneCount / project.assignmentCount) * 100);
};

export const toProjectCreateDto = (draft: EditProjectDraft): ProjectCreateDto | null => {
  const name = draft.name.trim();
  if (!name) {
    return null;
  }

  const dto: ProjectCreateDto = {
    name,
    teamMemberIds: draft.memberIds,
    isSetToScrum: draft.workMode === 'scrum',
  };

  // Brak wybranego koloru = pole pominięte, backend dobierze kolor automatycznie
  if (draft.hexColor) {
    dto.hexColor = draft.hexColor;
  }

  const description = draft.description.trim();
  if (description) {
    dto.description = description;
  }

  const companyId = emptyToNull(draft.clientId ?? '');
  if (companyId) {
    dto.companyId = companyId;
  }

  const startDate = emptyToNull(draft.startDate);
  if (startDate) {
    dto.startDate = startDate;
  }

  const expectedFinishDate = emptyToNull(draft.endDate);
  if (expectedFinishDate) {
    dto.expectedFinishDate = expectedFinishDate;
  }

  return dto;
};

export const mapProjectDetailToTopBar = (project: ProjectDetail): ProjectTopBarViewModel => ({
  id: project.id,
  name: project.name,
  clientName: project.companyName?.trim() || '—',
  description: project.description?.trim() || '—',
  startDate: formatProjectDateForDisplay(project.startDate),
  endDate: formatProjectDateForDisplay(project.expectedFinishDate),
  membersCount: project.teamMemberCount,
});

export const mapProjectDetailToEditDraft = (project: ProjectDetail): ProjectEditDraft => ({
  name: project.name,
  description: project.description?.trim() || '',
  startDate: toEditDateValue(project.startDate),
  endDate: toEditDateValue(project.expectedFinishDate),
  memberIds: project.teamMembers.map((member) => member.id),
  hexColor: project.hexColor ?? null,
});

export const mapProjectListItemToCard = (project: ProjectListItem): ProjectCardViewModel => ({
  id: project.id,
  name: project.name,
  hexColor: project.hexColor,
  clientName: project.companyName?.trim() || '—',
  description: project.description?.trim() || '—',
  startDate: formatProjectDateForDisplay(project.startDate),
  endDate: formatProjectDateForDisplay(project.expectedFinishDate),
  membersCount: project.teamMemberCount,
  progress: computeProjectProgress(project),
  status: project.isActive ? 'Aktywny' : 'Nieaktywny',
});
