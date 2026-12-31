import React from 'react';
import { EllipsisVerticalIcon, TrashIcon } from '@heroicons/react/24/outline';
import { useDraggable } from '@dnd-kit/core';
import Avatar from '../common/Avatar';
import { assignmentToKanbanCard } from '../../lib/assignmentMappers';
import { getInitialsFromName } from '../../hooks/users/useCurrentUser';
import { DRAG_GHOST } from '../../lib/dndStyles';
import { ASSIGNMENT_CARD_ATTRIBUTE } from '../../utils/kanbanAssignmentCache';
import { LabelChip } from '../tasks/LabelChip';

export type KanbanCardVM = ReturnType<typeof assignmentToKanbanCard>;

// card    - zwykła karta w kolumnie (przeciągalna, z menu)
// overlay - karta "pod kursorem" w trakcie przeciągania
// ghost   - podgląd w kolumnie docelowej, w miejscu, gdzie karta wyląduje po puszczeniu
type KanbanCardVariant = 'card' | 'overlay' | 'ghost';

type KanbanCardRootProps = React.HTMLAttributes<HTMLElement> & {
  ref?: React.Ref<HTMLElement>;
  [dataAttribute: `data-${string}`]: string | undefined;
};

type KanbanTaskCardViewProps = {
  task: KanbanCardVM;
  variant: KanbanCardVariant;
  isDragging?: boolean;
  isMenuOpen?: boolean;
  onMenuToggle?: (() => void) | undefined;
  onDelete?: (() => void) | undefined;
  menuRef?: React.RefObject<HTMLDivElement | null> | undefined;
  onClick?: (() => void) | undefined;
  rootProps?: KanbanCardRootProps;
};

// Sam wygląd karty, bez hooków dnd-kit. Ghost nie może rejestrować drugiego draggable z tym samym id -
// nadpisałby w dnd-kit węzeł karty, która jest właśnie przeciągana.
const KanbanTaskCardView: React.FC<KanbanTaskCardViewProps> = ({
  task,
  variant,
  isDragging = false,
  isMenuOpen = false,
  onMenuToggle,
  onDelete,
  menuRef,
  onClick,
  rootProps,
}) => {
  const isStatic = variant !== 'card';

  const stateClass = {
    card: `cursor-grab active:cursor-grabbing ${isDragging ? 'border-scrumdone-blue-main opacity-50' : 'border-slate-200 active:border-scrumdone-blue-main'}`,
    overlay: 'w-full box-border cursor-grabbing border-scrumdone-blue-main',
    ghost: `border-slate-200 ${DRAG_GHOST}`,
  }[variant];

  return (
    <article
      {...rootProps}
      aria-hidden={variant === 'ghost' ? true : undefined}
      onClick={isStatic ? undefined : onClick}
      className={`group rounded-[10px] border bg-white px-3 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors ${stateClass}`}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 title={task.name} className="min-w-0 flex-1 break-words line-clamp-2 font-segoe-ui text-[14px] leading-5 font-medium tracking-[-0.15px] text-slate-900 antialiased transition-colors group-hover:text-scrumdone-blue-main">{task.name}</h3>
        <div
          className={`relative shrink-0 ${isStatic ? 'pointer-events-none' : ''}`}
          ref={!isStatic && isMenuOpen ? menuRef : undefined}
        >
          <button
            type="button"
            aria-label="Opcje zadania"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            tabIndex={isStatic ? -1 : undefined}
            onPointerDown={(e) => {
              if (!isStatic) e.stopPropagation();
            }}
            onClick={(e) => {
              if (isStatic) return;
              e.stopPropagation();
              onMenuToggle?.();
            }}
            className={`rounded-md p-1 text-slate-700 transition-colors hover:bg-slate-50 ${
              isMenuOpen && !isStatic ? 'border border-slate-200 bg-white' : ''
            } ${isStatic ? 'invisible' : ''}`}
          >
            <EllipsisVerticalIcon className="h-4 w-4" />
          </button>

          {!isStatic && isMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-20 mt-1  overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg"
            >
              {/* <button
                type="button"
                role="menuitem"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit?.();
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50"
              >
                <PencilSquareIcon className="h-4 w-4" />
                Edytuj
              </button> */}
              <button
                type="button"
                role="menuitem"
                aria-label="Usuń zadanie"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete?.();
                }}
                className=" px-3 py-2 text-sm text-red-600 transition-colors hover:bg-red-50"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="mt-2 flex min-h-[22px] flex-wrap gap-1">
        {task.labels.slice(0, 2).map((label) => (
          <LabelChip key={label.id} name={label.name} hexColor={label.hexColor} size="sm" />
        ))}
        {task.labels.length > 2 && (
          <span
            className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500"
            title={task.labels.slice(2).map((label) => label.name).join(', ')}
          >
            +{task.labels.length - 2}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span
          className="h-2 w-2 rounded-full bg-slate-300"
          style={task.priorityHexColor ? { backgroundColor: task.priorityHexColor } : undefined}
          title={task.priorityName ?? 'Brak priorytetu'}
          aria-label={task.priorityName ?? 'Brak priorytetu'}
        />
        <div className="flex gap-2 items-center">
          <span className="font-segoe-ui text-[12px] leading-4 text-slate-500 antialiased">{task.formattedDueDate}</span>
          <div className="flex -space-x-1">
            {task.assignees.slice(0, 2).map((person) => (
              <Avatar
                key={`${task.id}-${person.id}`}
                initials={getInitialsFromName(person.name)}
                size="xs"
                bgClassName="bg-scrumdone-blue-main ring-2 ring-white"
                textClassName="text-white"
                imageSrc={person.profilePictureUrl ?? null}
              />
            ))}
            {task.assignees.length > 2 && (
              <div
                className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 font-segoe-ui text-[10px] font-medium text-slate-600 ring-2 ring-white"
                aria-label={`+${task.assignees.length - 2}`}
              >
                +{task.assignees.length - 2}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

type KanbanTaskCardProps = {
  task: KanbanCardVM;
  isMenuOpen?: boolean;
  onMenuToggle?: () => void;
  // Na razie nieużywane - przycisk "Edytuj" w menu jest zakomentowany
  onEdit?: () => void;
  onDelete?: () => void;
  menuRef?: React.RefObject<HTMLDivElement | null>;
  onClick?: () => void;
};

// Karta w kolumnie. Używa useDraggable (a nie useSortable), więc karty w kolumnie źródłowej
// nie rozsuwają się w trakcie przeciągania - miejsce docelowe pokazuje wyłącznie ghost.
export const KanbanTaskCard: React.FC<KanbanTaskCardProps> = ({
  task,
  isMenuOpen = false,
  onMenuToggle,
  onDelete,
  menuRef,
  onClick,
}) => {
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: task.id });

  return (
    <KanbanTaskCardView
      task={task}
      variant="card"
      isDragging={isDragging}
      isMenuOpen={isMenuOpen}
      onMenuToggle={onMenuToggle}
      onDelete={onDelete}
      menuRef={menuRef}
      onClick={onClick}
      rootProps={{
        ref: setNodeRef,
        [ASSIGNMENT_CARD_ATTRIBUTE]: task.id,
        ...attributes,
        ...listeners,
      }}
    />
  );
};

export const KanbanTaskCardOverlay: React.FC<{ task: KanbanCardVM }> = ({ task }) => (
  <KanbanTaskCardView task={task} variant="overlay" />
);

export const KanbanTaskCardGhost: React.FC<{ task: KanbanCardVM }> = ({ task }) => (
  <KanbanTaskCardView task={task} variant="ghost" />
);
