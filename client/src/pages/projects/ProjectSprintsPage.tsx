import React, { useEffect, useMemo, useState } from 'react';
import { formatCount, PLURALS } from '../../utils/plural';
import { useParams, useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, Cog6ToothIcon, PlusIcon } from '@heroicons/react/24/outline';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import SideBar from '../../components/layout/SideBar';
import TopBar from '../../components/layout/TopBar';
import ProjectTopBar from '../../components/projects/ProjectTopBar';
import Avatar from '../../components/common/Avatar';
import ScrollableTaskList from '../../components/common/ScrollableTaskList';
import CalendarPeopleFilter from '../../components/common/PeopleFilter';
import SprintEditModal, { type SprintEditDraft } from '../../components/sprints/SprintEditModal';
import SprintCreateModal from '../../components/sprints/SprintCreateModal';
import CloseAndStartSprintDialog from '../../components/sprints/CloseAndStartSprintDialog';
import TaskCreateModal from '../../components/tasks/TaskCreateModal';
import AssignmentMoveErrorBanner from '../../components/tasks/AssignmentMoveErrorBanner';
import { useCreateSprint } from '../../hooks/sprints/useCreateSprint';
import { useDeleteSprint } from '../../hooks/sprints/useDeleteSprint';
import { useProjectSprints } from '../../hooks/sprints/useProjectSprints';
import { useUpdateSprint } from '../../hooks/sprints/useUpdateSprint';
import {
  adjustSprintDraftEndDate,
  createEmptySprintDraft,
  formatSprintDisplayName,
  isGeneratedSprintDisplayName,
  mapSprintSummaryToEditDraft,
  mapSprintSummaryToSprintCard,
  toSprintCreateDto,
  toSprintUpdateDto,
} from '../../utils/sprintDisplay';
import { useAssignments } from '../../hooks/assignments/useAssignments';
import { useAssignmentPriorities } from '../../hooks/assignments/useAssignmentPriorities';
import { useProject } from '../../hooks/projects/useProject';
import {
  buildPeopleFilterOptions,
  mapTeamMembersToPersonFilters,
  matchesPeopleFilter,
} from '../../utils/assignmentFilters';
import {
  mapAssignmentToSprintBacklogTask,
  mapAssignmentToSprintTaskItem,
  matchesSprintCompletionFilter,
  type SprintBacklogTask,
  type SprintTaskItem,
} from '../../utils/sprintTaskMappers';
import { useUpdateAssignmentSprint } from '../../hooks/assignments/useUpdateAssignmentSprint';
import { useAssignmentMoveNotice } from '../../hooks/assignments/useOptimisticAssignmentUpdate';
import type { Assignment, AssignmentPriority } from '../../types/assignment';
import { taskDropAnimation } from '../../lib/dndDropAnimation';
import { compareAssignments, insertAssignmentSorted } from '../../utils/assignmentOrder';
import { DRAG_GHOST } from '../../lib/dndStyles';
import { ASSIGNMENT_CARD_ATTRIBUTE } from '../../utils/kanbanAssignmentCache';

const BACKLOG_ID = 'backlog';

// Hitbox strefy zrzutu = obszar pod kursorem. closestCorners porównywał narożniki
// wąskiej karty z backlogu z narożnikami szerokiej listy sprintu, przez co przy
// prawej krawędzi listy wygrywał pobliski backlog. Klawiatura nie ma kursora,
// więc wtedy zostajemy przy closestCorners.
const sprintCollisionDetection: CollisionDetection = (args) => {
  if (!args.pointerCoordinates) {
    return closestCorners(args);
  }

  return pointerWithin(args);
};

type SprintData = {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  totalTasks: number;
  completedTasks: number;
  status: 'Aktywny' | 'Zaplanowany' | 'Ukończony';
  tasks: SprintTaskItem[];
};

const sprintStatusBadgeMap: Record<string, string> = {
  Aktywny: 'bg-scrumdone-blue-main text-white',
  Zaplanowany: 'bg-white border border-blue-500 text-blue-500',
  Ukończony: 'bg-green-100 text-green-700',
};

// card    - zwykła karta (przeciągalna)
// overlay - karta "pod kursorem" w trakcie przeciągania
// ghost   - podgląd w miejscu, w którym zadanie wyląduje po puszczeniu
type TaskCardVariant = 'card' | 'overlay' | 'ghost';

type DraggableTaskCardProps = {
  taskId: string;
  className: string;
  onClick?: (() => void) | undefined;
  children: React.ReactNode;
};

// Opakowanie z useDraggable. Ghost i overlay renderują sam wygląd bez tego hooka - drugi draggable
// z tym samym id nadpisałby w dnd-kit węzeł karty, która jest właśnie przeciągana.
// useDraggable zamiast useSortable: karty w liście źródłowej nie rozsuwają się, miejsce docelowe pokazuje ghost.
const DraggableTaskCard: React.FC<DraggableTaskCardProps> = ({ taskId, className, onClick, children }) => {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: taskId });

  return (
    <div
      ref={setNodeRef}
      {...{ [ASSIGNMENT_CARD_ATTRIBUTE]: taskId }}
      {...attributes}
      {...listeners}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(event) => {
        if (!onClick) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      }}
      className={`${className} group cursor-grab active:cursor-grabbing ${onClick ? 'cursor-pointer' : ''} ${isDragging ? 'border-scrumdone-blue-main opacity-50' : 'border-slate-200 active:border-scrumdone-blue-main'}`}
    >
      {children}
    </div>
  );
};

// Overlay (karta pod kursorem) ma niebieską ramkę jak w Kanbanie
const staticVariantClass = (variant: TaskCardVariant) => {
  if (variant === 'overlay') return 'cursor-grabbing border-scrumdone-blue-main';
  if (variant === 'ghost') return `border-slate-200 ${DRAG_GHOST}`;
  return '';
};

type BacklogTaskCardProps = {
  task: SprintBacklogTask;
  variant?: TaskCardVariant;
  onClick?: () => void;
};

// Bez koloru ramki - dokłada go wariant (szara / niebieska przy przeciąganiu)
const backlogCardClass = 'rounded-lg border-2 bg-slate-50 p-2 transition-colors hover:bg-slate-100';

const BacklogTaskCardContent: React.FC<{ task: SprintBacklogTask }> = ({ task }) => (
  <>
    <div className="mb-1 flex items-start gap-2">
      <span
        className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-slate-300"
        style={task.priorityHexColor ? { backgroundColor: task.priorityHexColor } : undefined}
      />
      <p title={task.name} className="min-w-0 flex-1 break-words line-clamp-2 font-segoe-ui text-[12px] leading-4 text-slate-900 transition-colors group-hover:text-scrumdone-blue-main">{task.name}</p>
    </div>
    <div className="flex items-center gap-2">
      <Avatar initials={task.assigneeInitials} size="xs" />
      <span className="flex-1 font-segoe-ui text-[10px] tracking-[0.12px] leading-4 text-slate-700">{task.assigneeName}</span>
    </div>
  </>
);

const BacklogTaskCard: React.FC<BacklogTaskCardProps> = ({ task, variant = 'card', onClick }) => {
  if (variant !== 'card') {
    return (
      <div aria-hidden={variant === 'ghost' ? true : undefined} className={`${backlogCardClass} w-full box-border ${staticVariantClass(variant)}`}>
        <BacklogTaskCardContent task={task} />
      </div>
    );
  }

  return (
    <DraggableTaskCard taskId={task.id} onClick={onClick} className={backlogCardClass}>
      <BacklogTaskCardContent task={task} />
    </DraggableTaskCard>
  );
};

type SprintTaskRowProps = {
  task: SprintTaskItem;
  variant?: TaskCardVariant;
  onClick?: () => void;
};

const sprintRowClass = 'flex w-full min-w-0 items-center justify-between gap-3 rounded-lg border bg-white px-4 py-3 box-border transition-colors';

const SprintTaskRowContent: React.FC<{ task: SprintTaskItem }> = ({ task }) => (
  <>
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <span
        className="h-2 w-2 shrink-0 rounded-full bg-slate-300"
        style={task.priorityHexColor ? { backgroundColor: task.priorityHexColor } : undefined}
      />
      <p
        title={task.name}
        className={`min-w-0 truncate font-segoe-ui text-sm transition-colors group-hover:text-scrumdone-blue-main ${task.status === 'Ukończone' ? 'line-through text-slate-500' : 'text-slate-900'}`}
      >
        {task.name}
      </p>
    </div>
    <div className="flex shrink-0 items-center gap-3">
      <Avatar initials={task.assigneeInitials} size="xs" />
      <span className="font-segoe-ui text-xs text-slate-700">{task.assigneeName}</span>
      <span
        className={`rounded-lg px-2.5 py-1 font-segoe-ui text-xs font-medium ${task.status === 'Ukończone' ? 'border border-green-600 text-green-600' : 'bg-slate-100 text-slate-700'}`}
      >
        {task.status}
      </span>
      <span className="font-segoe-ui text-xs text-slate-500">{task.daysLeft}</span>
    </div>
  </>
);

const SprintTaskRow: React.FC<SprintTaskRowProps> = ({ task, variant = 'card', onClick }) => {
  if (variant !== 'card') {
    return (
      <div aria-hidden={variant === 'ghost' ? true : undefined} className={`${sprintRowClass} ${staticVariantClass(variant)}`}>
        <SprintTaskRowContent task={task} />
      </div>
    );
  }

  return (
    <DraggableTaskCard taskId={task.id} onClick={onClick} className={sprintRowClass}>
      <SprintTaskRowContent task={task} />
    </DraggableTaskCard>
  );
};

type SprintDropZoneProps = {
  sprintId: string;
  children: React.ReactNode;
  className?: string;
};

const SprintDropZone: React.FC<SprintDropZoneProps> = ({
  sprintId,
  children,
  className = '',
}) => {
  const { setNodeRef } = useDroppable({ id: sprintId });

  return (
    <div
      ref={setNodeRef}
      className={`min-h-28 bg-slate-50 ${className}`}
    >
      {children}
    </div>
  );
};

type BacklogDropZoneProps = {
  children: React.ReactNode;
};

// Droppable to cała sekcja backlogu (z nagłówkiem), żeby dało się upuścić zadanie
// także wtedy, gdy backlog jest pusty i lista kart ma zerową wysokość.
const BacklogDropZone: React.FC<BacklogDropZoneProps> = ({ children }) => {
  const { setNodeRef } = useDroppable({ id: BACKLOG_ID });

  return (
    <section
      ref={setNodeRef}
      data-backlog-id={BACKLOG_ID}
      className="rounded-[10px] border border-gray-200 bg-white p-4"
    >
      {children}
    </section>
  );
};

type ActiveDragItem =
  | { source: 'backlog'; task: SprintBacklogTask }
  | { source: 'sprint'; task: SprintTaskItem; sprintId: string };

const SPRINT_DATES_TAKEN_MESSAGE = 'Te daty są już zajęte przez inny sprint.';
const SPRINT_KANBAN_CREATE_MESSAGE =
  'Nie można tworzyć sprintów w trybie Kanban. Przełącz projekt na Scrum.';

const formatSprintWriteError = (error: unknown, fallback: string): string => {
  if (error instanceof ApiError && error.status === 409) {
    if (/not in Scrum mode|cannot add new sprints/i.test(error.message)) {
      return SPRINT_KANBAN_CREATE_MESSAGE;
    }

    if (/already taken/i.test(error.message) || error.message.trim() === 'Conflict') {
      return SPRINT_DATES_TAKEN_MESSAGE;
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
};

const getSprintDateRange = (sprint: SprintData) => `${sprint.startDate} - ${sprint.endDate}`;

const getSprintCompletionPercent = (sprint: SprintData) =>
  sprint.totalTasks > 0 ? Math.round((sprint.completedTasks / sprint.totalTasks) * 100) : 0;

const PriorityFilterSection: React.FC<{
  priorities: AssignmentPriority[];
  selectedPriorities: Record<string, boolean>;
  onToggle: (priorityId: string) => void;
  isLoading?: boolean;
}> = ({ priorities, selectedPriorities, onToggle, isLoading = false }) => (
  <section className="rounded-[10px] border border-gray-200 bg-white p-4">
    <h3 className="mb-3 font-segoe-ui text-[14px] font-medium text-slate-900">Priorytet</h3>
    {isLoading ? (
      <p className="font-segoe-ui text-sm text-slate-500 animate-pulse">Ładowanie priorytetów...</p>
    ) : priorities.length === 0 ? (
      <p className="font-segoe-ui text-sm text-slate-500">Brak priorytetów.</p>
    ) : (
      <div className="flex flex-col gap-2">
        {priorities.map((priority) => {
          const isSelected = selectedPriorities[priority.id] ?? false;

          return (
            <button
              key={priority.id}
              type="button"
              onClick={() => onToggle(priority.id)}
              className="flex items-center gap-2 text-left"
              aria-pressed={isSelected}
            >
              <span className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${isSelected ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-transparent'}`}>
                <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
              </span>
              <span
                className="h-2 w-2 rounded-full bg-slate-300"
                style={priority.hexColor ? { backgroundColor: priority.hexColor } : undefined}
              />
              <span className="font-segoe-ui text-sm text-slate-900">{priority.name}</span>
            </button>
          );
        })}
      </div>
    )}
  </section>
);

const ProjectSprintsPage: React.FC = () => {
  const { projectId = '' } = useParams();
  const navigate = useNavigate();
  const { data: project } = useProject(projectId);
  const isScrumProject = Boolean(project?.isSetToScrum);

  const { mutate: updateAssignmentSprint } = useUpdateAssignmentSprint();
  const moveError = useAssignmentMoveNotice();

  const {
    data: sprintsQueryData,
    isLoading: isSprintsLoading,
    isError: isSprintsError,
    error: sprintsError,
  } = useProjectSprints(projectId, 1, 50);
  const {
    mutate: updateSprint,
    isPending: isUpdatingSprint,
    isError: isUpdateSprintError,
    error: updateSprintError,
    reset: resetUpdateSprint,
  } = useUpdateSprint();
  const {
    mutate: deleteSprint,
    isPending: isDeletingSprint,
    isError: isDeleteSprintError,
    error: deleteSprintError,
    reset: resetDeleteSprint,
  } = useDeleteSprint();
  const {
    mutate: createSprint,
    isPending: isCreatingSprint,
    isError: isCreateSprintError,
    error: createSprintError,
    reset: resetCreateSprint,
  } = useCreateSprint();

  const { data: priorities, isLoading: isPrioritiesLoading } = useAssignmentPriorities();

  useEffect(() => {
    if (!project || project.isSetToScrum) return;
    navigate(`/projects/${projectId}/tablica-kanban`, { replace: true });
  }, [project, projectId, navigate]);

  const teamMembers = useMemo(
    () => mapTeamMembersToPersonFilters(project?.teamMembers ?? []),
    [project?.teamMembers],
  );

  const [selectedPriorities, setSelectedPriorities] = useState<Record<string, boolean>>({});
  const [selectedPeople, setSelectedPeople] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!priorities?.length) {
      return;
    }

    setSelectedPriorities((current) => {
      if (priorities.some((priority) => priority.id in current)) {
        return current;
      }

      return Object.fromEntries(priorities.map((priority) => [priority.id, true]));
    });
  }, [priorities]);

  const selectedPriorityIds = useMemo(
    () => priorities?.filter((priority) => selectedPriorities[priority.id]).map((priority) => priority.id) ?? [],
    [priorities, selectedPriorities],
  );

  const priorityList = priorities ?? [];
  const allPrioritiesSelected = !priorityList.length || priorityList.every((priority) => selectedPriorities[priority.id]);
  const noPrioritiesSelected = priorityList.length > 0 && priorityList.every((priority) => !selectedPriorities[priority.id]);

  const assignmentQuery = useMemo(() => ({
    ProjectIds: [projectId],
    Limit: 100,
    ...(!allPrioritiesSelected && !noPrioritiesSelected ? { PriorityIds: selectedPriorityIds } : {}),
  }), [
    projectId,
    allPrioritiesSelected,
    noPrioritiesSelected,
    selectedPriorityIds,
  ]);

  const { data: assignmentsData } = useAssignments(assignmentQuery);

  const peopleFilterOptions = useMemo(
    () => buildPeopleFilterOptions(teamMembers, assignmentsData?.items ?? []),
    [teamMembers, assignmentsData?.items],
  );

  const peopleFilterIds = useMemo(
    () => peopleFilterOptions.map((person) => person.id).join('|'),
    [peopleFilterOptions],
  );

  useEffect(() => {
    setSelectedPeople((current) => {
      let changed = false;
      const next = { ...current };

      for (const person of peopleFilterOptions) {
        if (!(person.id in next)) {
          next[person.id] = true;
          changed = true;
        }
      }

      for (const personId of Object.keys(next)) {
        if (!peopleFilterOptions.some((person) => person.id === personId)) {
          delete next[personId];
          changed = true;
        }
      }

      return changed ? next : current;
    });
  }, [projectId, peopleFilterIds, peopleFilterOptions]);

  const allPeopleSelected = peopleFilterOptions.length === 0
    || peopleFilterOptions.every((person) => selectedPeople[person.id] === true);
  const noPeopleSelected = peopleFilterOptions.length > 0
    && peopleFilterOptions.every((person) => selectedPeople[person.id] === false);

  const selectedAssigneeIds = useMemo(
    () => peopleFilterOptions
      .filter((person) => selectedPeople[person.id] === true)
      .map((person) => person.id),
    [peopleFilterOptions, selectedPeople],
  );

  const [sprintModalMessage, setSprintModalMessage] = useState<string | null>(null);
  const [activeDragItem, setActiveDragItem] = useState<ActiveDragItem | null>(null);
  const [dragOverSprintId, setDragOverSprintId] = useState<string | null>(null);
  const [isDragOverBacklog, setIsDragOverBacklog] = useState(false);
  const [expandedSprints, setExpandedSprints] = useState<Set<string>>(() => new Set());
  const [isSprintEditOpen, setIsSprintEditOpen] = useState(false);
  const [closeSprintTarget, setCloseSprintTarget] = useState<{
    sprintId: string;
    sprintName: string;
    startDate: string | null;
    endDate: string | null;
  } | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [createDraft, setCreateDraft] = useState<SprintEditDraft | null>(null);
  const [editingSprintId, setEditingSprintId] = useState<string | null>(null);
  const [sprintDraft, setSprintDraft] = useState<SprintEditDraft | null>(null);

  const [selectedSprints, setSelectedSprints] = useState<Record<string, boolean>>({});

  const [selectedStatuses, setSelectedStatuses] = useState<Record<string, boolean>>({
    ukonczne: true,
    nieukonczne: true,
  });

  const visibleAssignments = useMemo(() => {
    if (!assignmentsData?.items) {
      return [];
    }

    if (noPrioritiesSelected || noPeopleSelected) {
      return [];
    }

    let items = [...assignmentsData.items]
      .sort(compareAssignments)
      .filter((assignment) => matchesSprintCompletionFilter(assignment, selectedStatuses));

    if (!allPeopleSelected) {
      items = items.filter((assignment) =>
        matchesPeopleFilter(assignment.assignees, selectedAssigneeIds),
      );
    }

    return items;
  }, [
    assignmentsData?.items,
    allPeopleSelected,
    noPeopleSelected,
    noPrioritiesSelected,
    selectedAssigneeIds,
    selectedStatuses,
  ]);

  const backlogTasks = useMemo(
    () => visibleAssignments
      .filter((assignment) => !assignment.sprintId)
      .map(mapAssignmentToSprintBacklogTask),
    [visibleAssignments],
  );

  const baseSprints = useMemo((): SprintData[] => {
    if (!sprintsQueryData?.items) {
      return [];
    }

    return sprintsQueryData.items.map((summary) => {
      const card = mapSprintSummaryToSprintCard(summary);

      return {
        ...card,
        tasks: visibleAssignments
          .filter((assignment) => assignment.sprintId === summary.id)
          .map(mapAssignmentToSprintTaskItem),
      };
    });
  }, [sprintsQueryData?.items, visibleAssignments]);

  const sprints = useMemo(
    () => baseSprints.filter((sprint) => selectedSprints[sprint.id] !== false),
    [baseSprints, selectedSprints],
  );

  // Gdzie wyląduje przeciągane zadanie: cel (sprint/backlog) i pozycja w jego liście.
  // Listy są sortowane compareAssignments, więc pozycję liczymy tak samo jak po zapisie.
  const dropGhost = useMemo((): { target: string; index: number; assignment: Assignment } | null => {
    const target = isDragOverBacklog ? BACKLOG_ID : dragOverSprintId;
    if (!activeDragItem || !target) {
      return null;
    }

    const activeAssignment = visibleAssignments.find((assignment) => assignment.id === activeDragItem.task.id);
    if (!activeAssignment) {
      return null;
    }

    const targetSprintId = target === BACKLOG_ID ? null : target;
    const moved: Assignment = { ...activeAssignment, sprintId: targetSprintId };
    const targetList = visibleAssignments.filter((assignment) => (assignment.sprintId ?? null) === targetSprintId);
    const index = insertAssignmentSorted(targetList, moved).findIndex((assignment) => assignment.id === moved.id);

    return { target, index, assignment: moved };
  }, [activeDragItem, dragOverSprintId, isDragOverBacklog, visibleAssignments]);

  const backlogGhost = dropGhost?.target === BACKLOG_ID ? dropGhost : null;
  const backlogGhostCard = backlogGhost
    ? <BacklogTaskCard task={mapAssignmentToSprintBacklogTask(backlogGhost.assignment)} variant="ghost" />
    : null;

  const togglePriority = (priorityId: string) => {
    setSelectedPriorities((current) => ({
      ...current,
      [priorityId]: !current[priorityId],
    }));
  };

  const handleSelectedPeopleChange = (next: Record<string, boolean>) => {
    setSelectedPeople(next);
  };

  const isSavingSprint = isUpdatingSprint || isDeletingSprint;
  const sprintModalErrorMessage = isUpdateSprintError
    ? formatSprintWriteError(updateSprintError, 'Nie udało się zapisać sprintu.')
    : isDeleteSprintError
      ? deleteSprintError?.message
      : sprintModalMessage;

  const resetSprintModalMutations = () => {
    resetUpdateSprint();
    resetDeleteSprint();
    setSprintModalMessage(null);
  };

  useEffect(() => {
    if (sprints.length === 0) {
      return;
    }

    setExpandedSprints((currentExpanded) => {
      const nextExpanded = new Set(currentExpanded);

      for (const sprint of sprints) {
        if (sprint.status === 'Aktywny' || sprint.status === 'Zaplanowany') {
          nextExpanded.add(sprint.id);
        }
      }

      return nextExpanded;
    });
  }, [sprints]);

  useEffect(() => {
    if (baseSprints.length === 0) {
      return;
    }

    setSelectedSprints((currentSelected) => {
      const nextSelected = { ...currentSelected };
      let changed = false;

      for (const sprint of baseSprints) {
        if (!(sprint.id in nextSelected)) {
          nextSelected[sprint.id] = true;
          changed = true;
        }
      }

      return changed ? nextSelected : currentSelected;
    });
  }, [baseSprints]);

  const closeSprintEditModal = () => {
    resetSprintModalMutations();
    setIsSprintEditOpen(false);
    setEditingSprintId(null);
    setSprintDraft(null);
  };

  const openSprintEditModal = (sprint: SprintData) => {
    resetSprintModalMutations();

    const summary = sprintsQueryData?.items.find((item) => item.id === sprint.id);
    setEditingSprintId(sprint.id);
    setSprintDraft(
      summary
        ? mapSprintSummaryToEditDraft(summary)
        : {
            title: sprint.title === '—' || isGeneratedSprintDisplayName(sprint.title) ? '' : sprint.title,
            startDate: sprint.startDate === '—' ? '' : sprint.startDate,
            endDate: sprint.endDate === '—' ? '' : sprint.endDate,
          },
    );
    setIsSprintEditOpen(true);
  };

  const handleSprintDraftSave = () => {
    if (!editingSprintId || !sprintDraft) {
      return;
    }

    const dto = toSprintUpdateDto(sprintDraft);
    if (!dto) {
      setSprintModalMessage('Nazwa sprintu jest wymagana.');
      return;
    }

    setSprintModalMessage(null);
    updateSprint(
      { id: editingSprintId, projectId, data: dto },
      {
        onSuccess: () => {
          closeSprintEditModal();
        },
      },
    );
  };

  const handleStartNextSprint = () => {
    if (!editingSprintId) {
      return;
    }

    const summary = sprintsQueryData?.items.find((item) => item.id === editingSprintId);
    setCloseSprintTarget({
      sprintId: editingSprintId,
      sprintName: formatSprintDisplayName({
        name: summary?.name?.trim() || sprintDraft?.title,
        startDate: summary?.startDate,
        endDate: summary?.endDate,
      }),
      startDate: summary?.startDate ?? null,
      endDate: summary?.endDate ?? null,
    });
  };

  const adjustEditingSprintEndDate = (days: number) => {
    if (!sprintDraft) {
      return;
    }

    resetUpdateSprint();
    const result = adjustSprintDraftEndDate(sprintDraft, days);

    if ('message' in result) {
      setSprintModalMessage(result.message);
      return;
    }

    setSprintModalMessage(null);
    setSprintDraft(result.draft);
  };

  const handleDeleteSprint = () => {
    if (!editingSprintId) {
      return;
    }

    setSprintModalMessage(null);
    deleteSprint(
      { id: editingSprintId, projectId },
      {
        onSuccess: () => {
          closeSprintEditModal();
        },
      },
    );
  };

  const toggleSprint = (sprintId: string) => {
    const newExpanded = new Set(expandedSprints);
    if (newExpanded.has(sprintId)) {
      newExpanded.delete(sprintId);
    } else {
      newExpanded.add(sprintId);
    }
    setExpandedSprints(newExpanded);
  };

  const groupedSprints = {
    active: sprints.filter((s) => s.status === 'Aktywny'),
    planned: sprints.filter((s) => s.status === 'Zaplanowany'),
    completed: sprints.filter((s) => s.status === 'Ukończony'),
  };

  const sprintCount = sprintsQueryData?.totalCount ?? baseSprints.length;

  const createSprintErrorMessage = isCreateSprintError
    ? formatSprintWriteError(createSprintError, 'Nie udało się utworzyć sprintu.')
    : null;

  const openCreateModal = () => {
    if (!isScrumProject) {
      return;
    }

    resetCreateSprint();
    setCreateDraft(createEmptySprintDraft(`Sprint ${sprintCount + 1}`));
    setIsCreateModalOpen(true);
  };

  const closeCreateModal = () => {
    resetCreateSprint();
    setIsCreateModalOpen(false);
    setCreateDraft(null);
  };

  const handleCreateSprint = () => {
    if (!createDraft || !isScrumProject) {
      return;
    }

    const dto = toSprintCreateDto(createDraft);
    if (!dto) {
      return;
    }

    createSprint(
      { projectId, data: dto },
      {
        onSuccess: () => {
          closeCreateModal();
        },
      },
    );
  };

  // Lista zadań sprintu z ghostem w miejscu, w które trafi przeciągane zadanie
  const renderSprintTasks = (sprint: SprintData, spacingClass: string) => {
    const ghost = dropGhost?.target === sprint.id ? dropGhost : null;

    if (sprint.tasks.length === 0 && !ghost) {
      return (
        <div className="py-7 text-center">
          <p className="font-segoe-ui text-sm font-medium text-slate-500">
            Brak zadań w tym sprincie — przeciągnij zadanie z backlogu
          </p>
        </div>
      );
    }

    const ghostRow = ghost ? <SprintTaskRow task={mapAssignmentToSprintTaskItem(ghost.assignment)} variant="ghost" /> : null;

    return (
      <div className={spacingClass}>
        {sprint.tasks.map((task, index) => (
          <React.Fragment key={task.id}>
            {ghost?.index === index ? ghostRow : null}
            <SprintTaskRow task={task} onClick={() => navigate(`/task/${task.id}`)} />
          </React.Fragment>
        ))}
        {ghost?.index === sprint.tasks.length ? ghostRow : null}
      </div>
    );
  };

  const renderSprintList = () => {
    if (isSprintsLoading) {
      return (
        <p className="py-8 font-segoe-ui text-sm text-slate-500 animate-pulse">
          Ładowanie sprintów...
        </p>
      );
    }

    if (isSprintsError) {
      return (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 font-segoe-ui text-sm text-red-700">
          Nie udało się załadować sprintów{sprintsError?.message ? `: ${sprintsError.message}` : '.'}
        </div>
      );
    }

    if (sprints.length === 0) {
      return (
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-10 text-center">
          <h2 className="font-segoe-ui text-lg font-medium text-slate-800">Brak sprintów</h2>
          <p className="mt-2 font-segoe-ui text-sm text-slate-500">W tym projekcie nie ma jeszcze żadnych sprintów.</p>
        </div>
      );
    }

    return (
      <>
        {groupedSprints.active.length > 0 && (
          <div>
            <h3 className="mb-4 font-segoe-ui text-sm font-medium text-slate-600">Aktywny sprint</h3>
            <div className="space-y-3">
              {groupedSprints.active.map((sprint) => (
                <div
                  key={sprint.id}
                  className="overflow-hidden rounded-xl border-2 border-sky-400"
                >
                  <div className="border-b border-slate-200 bg-white px-5 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => toggleSprint(sprint.id)}
                        className="flex flex-1 items-start gap-3"
                      >
                        {expandedSprints.has(sprint.id) ? (
                          <ChevronUpIcon className="mt-1 h-5 w-5 shrink-0" />
                        ) : (
                          <ChevronDownIcon className="mt-1 h-5 w-5 shrink-0" />
                        )}
                        <div className="text-left">
                          <h4 className="font-segoe-ui text-base font-medium text-slate-900">{sprint.title}</h4>
                          <p className="font-segoe-ui text-sm text-slate-500">
                            {getSprintDateRange(sprint)} • {formatCount(sprint.totalTasks, PLURALS.tasks)} •{' '}
                            <span className="font-medium text-green-600">
                              {formatCount(sprint.completedTasks, PLURALS.completed)} ({getSprintCompletionPercent(sprint)}%)
                            </span>
                          </p>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className={`rounded-lg px-3 py-1 font-segoe-ui text-xs font-medium ${sprintStatusBadgeMap[sprint.status]}`}>
                          {sprint.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => openSprintEditModal(sprint)}
                          className="flex h-6 w-6 items-center justify-center text-slate-600 hover:text-slate-900"
                          aria-label={`Edytuj sprint ${sprint.title}`}
                        >
                          <Cog6ToothIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {expandedSprints.has(sprint.id) && (
                    <SprintDropZone
                      sprintId={sprint.id}
                      className="px-4 py-3"
                    >
                      {renderSprintTasks(sprint, 'space-y-3')}
                    </SprintDropZone>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {groupedSprints.planned.length > 0 && (
          <div>
            <h3 className="mb-4 font-segoe-ui text-sm font-medium text-slate-600">
              Zaplanowane sprinty ({groupedSprints.planned.length})
            </h3>
            <div className="space-y-3">
              {groupedSprints.planned.map((sprint) => (
                <div
                  key={sprint.id}
                  className="overflow-hidden rounded-xl border border-slate-200"
                >
                  <div className="border-b border-slate-200 bg-white px-5 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => toggleSprint(sprint.id)}
                        className="flex flex-1 items-start gap-3"
                      >
                        {expandedSprints.has(sprint.id) ? (
                          <ChevronUpIcon className="mt-1 h-5 w-5 shrink-0" />
                        ) : (
                          <ChevronDownIcon className="mt-1 h-5 w-5 shrink-0" />
                        )}
                        <div className="text-left">
                          <h4 className="font-segoe-ui text-base font-medium text-slate-900">{sprint.title}</h4>
                          <p className="font-segoe-ui text-sm text-slate-500">
                            {getSprintDateRange(sprint)} • {formatCount(sprint.totalTasks, PLURALS.tasks)}
                          </p>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className={`rounded-lg px-3 py-1 font-segoe-ui text-xs font-medium ${sprintStatusBadgeMap[sprint.status]}`}>
                          {sprint.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => openSprintEditModal(sprint)}
                          className="flex h-6 w-6 items-center justify-center text-slate-600 hover:text-slate-900"
                          aria-label={`Edytuj sprint ${sprint.title}`}
                        >
                          <Cog6ToothIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {expandedSprints.has(sprint.id) && (
                    <SprintDropZone
                      sprintId={sprint.id}
                      className="px-5 py-4"
                    >
                      {renderSprintTasks(sprint, 'space-y-3')}
                    </SprintDropZone>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {groupedSprints.completed.length > 0 && (
          <div>
            <h3 className="mb-4 font-segoe-ui text-sm font-medium text-slate-600">
              Ukończone sprinty ({groupedSprints.completed.length})
            </h3>
            <div className="space-y-3">
              {groupedSprints.completed.map((sprint) => (
                <div
                  key={sprint.id}
                  className="overflow-hidden rounded-xl border border-slate-200"
                >
                  <div className="border-b border-slate-200 bg-white px-5 py-4">
                    <div className="flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => toggleSprint(sprint.id)}
                        className="flex flex-1 items-start gap-3"
                      >
                        {expandedSprints.has(sprint.id) ? (
                          <ChevronUpIcon className="mt-1 h-5 w-5 shrink-0" />
                        ) : (
                          <ChevronDownIcon className="mt-1 h-5 w-5 shrink-0" />
                        )}
                        <div className="text-left">
                          <h4 className="font-segoe-ui text-base font-medium text-slate-900">{sprint.title}</h4>
                          <p className="font-segoe-ui text-sm text-slate-500">
                            {getSprintDateRange(sprint)} • {formatCount(sprint.totalTasks, PLURALS.tasks)} •{' '}
                            <span className="font-medium text-green-600">
                              {formatCount(sprint.completedTasks, PLURALS.completed)} ({getSprintCompletionPercent(sprint)}%)
                            </span>
                          </p>
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className={`rounded-full px-3 py-1 font-segoe-ui text-xs font-medium ${sprintStatusBadgeMap[sprint.status]}`}>
                          {sprint.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => openSprintEditModal(sprint)}
                          className="flex h-6 w-6 items-center justify-center text-slate-600 hover:text-slate-900"
                          aria-label={`Edytuj sprint ${sprint.title}`}
                        >
                          <Cog6ToothIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {expandedSprints.has(sprint.id) && (
                    <SprintDropZone
                      sprintId={sprint.id}
                      className="px-5 py-3"
                    >
                      {renderSprintTasks(sprint, 'space-y-2')}
                    </SprintDropZone>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </>
    );
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const handleDragStart = ({ active }: DragStartEvent) => {
    const activeId = String(active.id);
    const backlogTask = backlogTasks.find((item) => item.id === activeId);
    if (backlogTask) {
      setActiveDragItem({ source: 'backlog', task: backlogTask });
      return;
    }

    const sourceSprint = sprints.find((sprint) => sprint.tasks.some((task) => task.id === activeId));
    const sprintTask = sourceSprint?.tasks.find((task) => task.id === activeId);
    if (sourceSprint && sprintTask) {
      setActiveDragItem({ source: 'sprint', task: sprintTask, sprintId: sourceSprint.id });
    }
  };

  const findSprintByDropTarget = (overId: string) => {
    const sprintById = sprints.find((sprint) => sprint.id === overId);
    if (sprintById) {
      return sprintById;
    }

    return sprints.find((sprint) => sprint.tasks.some((task) => task.id === overId));
  };

  const findSprintWithTask = (taskId: string) =>
    sprints.find((sprint) => sprint.tasks.some((task) => task.id === taskId));

  const isBacklogDropTarget = (overId: string) =>
    overId === BACKLOG_ID || backlogTasks.some((task) => task.id === overId);


  const handleDragOver = ({ over }: DragOverEvent) => {
    if (!over) {
      setDragOverSprintId(null);
      setIsDragOverBacklog(false);
      return;
    }

    const overId = String(over.id);

    // W miejscu, z którego zadanie wzięto, nie pokazujemy ghosta - upuszczenie tam niczego nie zmienia
    if (isBacklogDropTarget(overId)) {
      setDragOverSprintId(null);
      setIsDragOverBacklog(activeDragItem?.source !== 'backlog');
      return;
    }

    setIsDragOverBacklog(false);
    const targetSprint = findSprintByDropTarget(overId);
    const isSourceSprint = activeDragItem?.source === 'sprint' && activeDragItem.sprintId === targetSprint?.id;
    setDragOverSprintId(targetSprint && !isSourceSprint ? targetSprint.id : null);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveDragItem(null);
    setDragOverSprintId(null);
    setIsDragOverBacklog(false);
    if (!over) {
      return;
    }

    const activeId = String(active.id);
    const overId = String(over.id);
    const sourceSprint = findSprintWithTask(activeId);
    const backlogTask = backlogTasks.find((task) => task.id === activeId);

    if (isBacklogDropTarget(overId)) {
      if (!sourceSprint) {
        return;
      }

      updateAssignmentSprint({ id: activeId, sprintId: null });
      return;
    }

    const targetSprint = findSprintByDropTarget(overId);

    if (!targetSprint || !expandedSprints.has(targetSprint.id)) {
      return;
    }

    if (sourceSprint?.id === targetSprint.id) {
      return;
    }

    if (backlogTask || sourceSprint) {
      updateAssignmentSprint({ id: activeId, sprintId: targetSprint.id });
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F9FAFB]">
      <SideBar />
      <TopBar />

      <main className="ml-64 flex h-screen flex-col overflow-hidden pt-(--app-header-h)">
        <ProjectTopBar projectId={projectId} />

        <section className="mx-6 mt-6 mb-6 flex min-h-0 flex-1 flex-col overflow-y-auto xl:overflow-hidden">
          <AssignmentMoveErrorBanner message={moveError} />
          <DndContext
            sensors={sensors}
            collisionDetection={sprintCollisionDetection}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragCancel={() => {
              setActiveDragItem(null);
              setDragOverSprintId(null);
              setIsDragOverBacklog(false);
            }}
            onDragEnd={handleDragEnd}
          >
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="grid min-h-0 flex-1 gap-6 overflow-hidden xl:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 space-y-6 overscroll-contain pr-1 xl:min-h-0 xl:overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-segoe-ui text-[18px] leading-7 font-medium tracking-[-0.44px] text-slate-900 antialiased">
                  Wszystkie sprinty ({sprintCount})
                </h2>
                {isScrumProject ? (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    disabled={!projectId}
                    className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-scrumdone-blue-main px-4 py-2.5 font-segoe-ui text-[14px] leading-5 font-medium text-white transition-colors hover:bg-[#00A0DD] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <PlusIcon className="h-4 w-4 stroke-2" />
                    Dodaj sprint
                  </button>
                ) : null}
              </div>
              {renderSprintList()}
            </div>

            {/* Filtry po prawej */}
            <aside className="flex min-h-0 flex-col gap-4 overscroll-contain pl-1 xl:min-h-0 xl:overflow-y-auto">
              {/* Backlog */}
              <BacklogDropZone>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-segoe-ui text-[14px] font-medium text-slate-900">
                    Backlog ({backlogTasks.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsTaskModalOpen(true)}
                    className="flex px-2 py-2 items-center justify-center rounded-lg bg-scrumdone-blue-main px-4 text-sm font-medium text-white hover:bg-blue-600"
                    title="Dodaj zadanie"
                  >
                    + Dodaj zadanie
                  </button>
                </div>
                {backlogTasks.length === 0 && !backlogGhost ? (
                  <div className="flex min-h-24 items-center justify-center rounded-lg border-2 border-dashed border-slate-200 px-3 text-center">
                    <p className="font-segoe-ui text-xs font-medium text-slate-500">
                      Backlog jest pusty — przeciągnij tu zadanie ze sprintu
                    </p>
                  </div>
                ) : (
                  <ScrollableTaskList visibleCount={5} className="flex flex-col gap-2">
                    {backlogTasks.map((task, index) => (
                      <React.Fragment key={task.id}>
                        {backlogGhost?.index === index ? backlogGhostCard : null}
                        <BacklogTaskCard task={task} onClick={() => navigate(`/task/${task.id}`)} />
                      </React.Fragment>
                    ))}
                    {backlogGhost?.index === backlogTasks.length ? backlogGhostCard : null}
                  </ScrollableTaskList>
                )}
              </BacklogDropZone>
              
              {/* Sprinty */}
              <section className="rounded-[10px] border border-gray-200 bg-white p-4">
                <h3 className="mb-3 font-segoe-ui text-[14px] font-medium text-slate-900">Sprinty</h3>
                <div className="flex flex-col gap-2">
                  {baseSprints.map((sprint) => {
                    const sprintId = sprint.id;
                    const isSelected = selectedSprints[sprintId] ?? true;

                    return (
                      <button
                        key={sprintId}
                        type="button"
                        onClick={() =>
                          setSelectedSprints((prev) => ({
                            ...prev,
                            [sprintId]: !isSelected,
                          }))
                        }
                        className="flex items-center gap-2 text-left"
                        aria-pressed={isSelected}
                      >
                        <span className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${isSelected ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-transparent'}`}>
                          <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
                        </span>
                        <span className="font-segoe-ui text-sm text-slate-900">{sprint.title}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <PriorityFilterSection
                priorities={priorities ?? []}
                selectedPriorities={selectedPriorities}
                onToggle={togglePriority}
                isLoading={isPrioritiesLoading}
              />

              <CalendarPeopleFilter
                people={peopleFilterOptions}
                title="Członkowie zespołu"
                selectedPeople={selectedPeople}
                onSelectedPeopleChange={handleSelectedPeopleChange}
              />

              {/* Status ukończenia */}
              <section className="rounded-[10px] border border-gray-200 bg-white p-4">
                <h3 className="mb-3 font-segoe-ui text-[14px] font-medium text-slate-900">Status ukończenia</h3>
                <div className="flex flex-col gap-2">
                  {[
                    { id: 'ukonczne', label: 'Ukończone' },
                    { id: 'nieukonczne', label: 'Nieukończone' },
                  ].map((status) => {
                    const isSelected = selectedStatuses[status.id] ?? true;

                    return (
                      <button
                        key={status.id}
                        type="button"
                        onClick={() =>
                          setSelectedStatuses((prev) => ({
                            ...prev,
                            [status.id]: !prev[status.id],
                          }))
                        }
                        className="flex items-center gap-2 text-left"
                        aria-pressed={isSelected}
                      >
                        <span className={`flex h-4 w-4 items-center justify-center rounded border transition-colors ${isSelected ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-transparent'}`}>
                          <CheckIcon className="h-3 w-3" strokeWidth={2.5} />
                        </span>
                        <span className="font-segoe-ui text-sm text-slate-900">{status.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </aside>
            </div>
            </div>

            <DragOverlay dropAnimation={taskDropAnimation}>
              {activeDragItem?.source === 'backlog' ? (
                <BacklogTaskCard task={activeDragItem.task} variant="overlay" />
              ) : null}
              {activeDragItem?.source === 'sprint' ? (
                <SprintTaskRow task={activeDragItem.task} variant="overlay" />
              ) : null}
            </DragOverlay>
          </DndContext>
        </section>
      </main>

      <TaskCreateModal
        isOpen={isTaskModalOpen}
        onClose={() => setIsTaskModalOpen(false)}
        teamMembers={teamMembers}
        projectId={projectId}
      />

      <SprintCreateModal
        isOpen={isCreateModalOpen}
        draft={createDraft}
        onClose={closeCreateModal}
        onSave={handleCreateSprint}
        onDraftChange={setCreateDraft}
        isSaving={isCreatingSprint}
        errorMessage={createSprintErrorMessage}
      />

      {/* Gdy nad edycją sprintu otwarte jest zakończenie sprintu, edycja jest ukryta (nie zamknięta) - widać tylko jeden popup */}
      <div hidden={closeSprintTarget !== null}>
        <SprintEditModal
          isOpen={isSprintEditOpen}
          draft={sprintDraft}
          onClose={closeSprintEditModal}
          onSave={handleSprintDraftSave}
          onDraftChange={(nextDraft) => {
            resetUpdateSprint();
            setSprintModalMessage(null);
            setSprintDraft(nextDraft);
          }}
          onStartNextSprint={handleStartNextSprint}
          onExtendSprint={() => adjustEditingSprintEndDate(7)}
          onShortenSprint={() => adjustEditingSprintEndDate(-7)}
          onDeleteSprint={handleDeleteSprint}
          isSaving={isSavingSprint}
          errorMessage={sprintModalErrorMessage}
        />
      </div>

      <CloseAndStartSprintDialog
        isOpen={closeSprintTarget !== null}
        projectId={projectId}
        sprintId={closeSprintTarget?.sprintId ?? ''}
        sprintName={closeSprintTarget?.sprintName ?? ''}
        startDate={closeSprintTarget?.startDate ?? null}
        endDate={closeSprintTarget?.endDate ?? null}
        nextSprintName={`Sprint ${sprintCount + 1}`}
        onClose={() => setCloseSprintTarget(null)}
        onFinished={() => {
          setCloseSprintTarget(null);
          closeSprintEditModal();
        }}
      />
    </div>
  );
};

export default ProjectSprintsPage;
