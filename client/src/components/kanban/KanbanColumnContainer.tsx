import React, { useMemo } from 'react';
import { formatCount, PLURALS } from '../../utils/plural';
import { useDroppable } from '@dnd-kit/core';
import { KANBAN_COLUMN_PAGE_SIZE, useKanbanColumnAssignments } from '../../hooks/assignments/useAssignments';
import { assignmentToKanbanCard } from '../../lib/assignmentMappers';
import type { Assignment, AssignmentQueryParams } from '../../types/assignment';
import { compareAssignments, insertAssignmentSorted } from '../../utils/assignmentOrder';
import { KanbanTaskCard, KanbanTaskCardGhost } from './KanbanTaskCard';

type KanbanCardVM = ReturnType<typeof assignmentToKanbanCard>;

type KanbanColumnContainerProps = {
  statusId: string;
  title: string;
  accentColor: string;
  baseQuery: AssignmentQueryParams;
  enabled: boolean;
  // Przeciągane zadanie - pokazywane jako ghost tylko w kolumnie docelowej (null w pozostałych)
  ghostAssignment: Assignment | null;
  openMenuTaskId: string | null;
  menuRef: React.RefObject<HTMLDivElement | null>;
  onMenuToggle: (taskId: string) => void;
  onEditTask: (task: KanbanCardVM, assignment: Assignment) => void;
  onDeleteTask: (task: KanbanCardVM) => void;
  onTaskClick: (task: KanbanCardVM) => void;
};

const KanbanColumnContainer: React.FC<KanbanColumnContainerProps> = ({
  statusId,
  title,
  accentColor,
  baseQuery,
  enabled,
  ghostAssignment,
  openMenuTaskId,
  menuRef,
  onMenuToggle,
  onEditTask,
  onDeleteTask,
  onTaskClick,
}) => {
  const { setNodeRef } = useDroppable({ id: statusId });
  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useKanbanColumnAssignments(statusId, baseQuery, enabled);

  const loadedAssignments = useMemo(
    () => data?.pages.flatMap((page) => page.items) ?? [],
    [data?.pages],
  );

  const totalCount = Number(data?.pages[0]?.totalCount ?? 0);

  const sortedAssignments = useMemo(
    () => [...loadedAssignments].sort(compareAssignments),
    [loadedAssignments],
  );

  const tasks = useMemo(() => sortedAssignments.map(assignmentToKanbanCard), [sortedAssignments]);

  // Ghost wstawiamy tą samą funkcją, której używa cache po zmianie statusu,
  // więc stoi dokładnie tam, gdzie karta pojawi się po upuszczeniu.
  const ghostIndex = useMemo(() => {
    if (!ghostAssignment) return -1;
    return insertAssignmentSorted(sortedAssignments, ghostAssignment).findIndex((item) => item.id === ghostAssignment.id);
  }, [ghostAssignment, sortedAssignments]);

  const ghostTask = useMemo(
    () => (ghostAssignment && ghostIndex !== -1 ? assignmentToKanbanCard(ghostAssignment) : null),
    [ghostAssignment, ghostIndex],
  );

  const showPagedCount = hasNextPage || totalCount > KANBAN_COLUMN_PAGE_SIZE;
  const countLabel = showPagedCount ? `${tasks.length}/${totalCount}` : String(tasks.length);

  return (
    <section
      ref={setNodeRef}
      className={[
        'flex min-h-80 min-w-0 flex-col gap-2',
        // Separator between columns: horizontal on narrow screens, vertical on xl (5-column grid)
        'border-t border-slate-300 pt-4 first:border-t-0 first:pt-0',
        'xl:border-t-0 xl:border-l xl:px-4 xl:pt-0 xl:first:border-l-0 xl:first:pl-0 xl:last:pr-0',
      ].join(' ')}
    >
      <header className="flex items-center gap-2">
        <span
          className="h-6 w-1 rounded-full bg-slate-400"
          style={accentColor ? { backgroundColor: accentColor } : undefined}
          aria-hidden="true"
        />
        <h3 className="min-w-0 truncate font-segoe-ui text-[16px] leading-6 font-normal text-slate-900 antialiased">
          {title}
        </h3>
        <span
          className="ml-1 inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 px-2 text-[12px] font-medium text-slate-600 antialiased"
          title={showPagedCount ? `Wyświetlono ${tasks.length} z ${formatCount(totalCount, PLURALS.tasksGenitive)}` : undefined}
        >
          {countLabel}
        </span>
      </header>

      {/* Cała kolumna (z nagłówkiem) jest strefą zrzutu; cel pokazuje ghost, kolumna się nie podświetla */}
      <div className="mt-2 flex flex-1 flex-col gap-2">
        {isLoading && (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-3 py-6 text-center font-segoe-ui text-sm text-slate-500 animate-pulse">
            Ładowanie zadań...
          </div>
        )}

        {!isLoading && tasks.map((task, index) => {
          const assignment = loadedAssignments.find((item) => item.id === task.id);

          return (
            <React.Fragment key={task.id}>
              {ghostTask && index === ghostIndex ? <KanbanTaskCardGhost task={ghostTask} /> : null}
              <KanbanTaskCard
                task={task}
                isMenuOpen={openMenuTaskId === task.id}
                menuRef={menuRef}
                onMenuToggle={() => onMenuToggle(task.id)}
                onEdit={() => assignment && onEditTask(task, assignment)}
                onDelete={() => onDeleteTask(task)}
                onClick={() => onTaskClick(task)}
              />
            </React.Fragment>
          );
        })}

        {!isLoading && ghostTask && ghostIndex === tasks.length ? <KanbanTaskCardGhost task={ghostTask} /> : null}

        {!isLoading && tasks.length === 0 && !ghostTask && (
          <div className="h-24 rounded-lg border-2 border-dashed border-slate-100 bg-slate-50/50" />
        )}

        {!isLoading && hasNextPage && (
          <button
            type="button"
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 font-segoe-ui text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isFetchingNextPage ? 'Ładowanie...' : 'Pokaż więcej'}
          </button>
        )}
      </div>
    </section>
  );
};

export default KanbanColumnContainer;
