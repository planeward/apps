import { useMemo, useState } from "react";

import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { GripVerticalIcon } from "lucide-react";

import { cn } from "@repo/ui/lib/utils";

import {
  columnsOf,
  doneStatusIds,
  positionAt,
  sortStatuses,
} from "@/lib/board-state";
import type { UpdateTaskInput } from "@/lib/task-input";
import type { StatusJson, TaskJson } from "@/lib/types";

import {
  BoardColumns,
  COLUMN_CLASS,
  ColumnHeader,
  TaskCardBody,
  TaskMenu,
} from "./task-card";

/** Task ids per status id. */
type IdColumns = Record<string, string[]>;

const COLUMN_PREFIX = "column:";
const columnId = (statusId: string) => `${COLUMN_PREFIX}${statusId}`;

function containerOf(columns: IdColumns, id: UniqueIdentifier): string | null {
  const value = String(id);
  if (value.startsWith(COLUMN_PREFIX)) {
    const statusId = value.slice(COLUMN_PREFIX.length);
    return statusId in columns ? statusId : null;
  }
  return (
    Object.keys(columns).find((statusId) =>
      columns[statusId]!.includes(value)
    ) ?? null
  );
}

/**
 * The Kanban board, one column per project status in rank order. Drag a
 * card by its handle (pointer or keyboard: focus the handle, Space to lift,
 * arrow keys to move, Space to drop, Escape to cancel), or use the card's
 * menu to move it.
 */
export function KanbanBoard({
  statuses,
  tasks,
  today,
  onMove,
  onOpen,
  onDelete,
}: {
  statuses: StatusJson[];
  tasks: TaskJson[];
  today: string;
  onMove: (taskId: string, input: UpdateTaskInput) => void;
  onOpen: (task: TaskJson) => void;
  onDelete: (task: TaskJson) => void;
}) {
  const ordered = useMemo(() => sortStatuses(statuses), [statuses]);
  const statusById = useMemo(
    () => new Map(ordered.map((status) => [status.id, status])),
    [ordered]
  );
  const done = useMemo(() => doneStatusIds(statuses), [statuses]);
  const byId = useMemo(
    () => new Map(tasks.map((task) => [task.id, task])),
    [tasks]
  );
  const saved = useMemo(() => {
    const columns = columnsOf(ordered, tasks);
    return Object.fromEntries(
      ordered.map((status) => [
        status.id,
        (columns[status.id] ?? []).map((task) => task.id),
      ])
    ) as IdColumns;
  }, [ordered, tasks]);

  // While dragging, the board shows this working copy; it resets on drop.
  const [dragging, setDragging] = useState<IdColumns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const columns = dragging ?? saved;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const titleOf = (id: UniqueIdentifier) =>
    byId.get(String(id))?.title ?? "the task";
  const describe = (id: UniqueIdentifier) => {
    const statusId = containerOf(columns, id);
    const name = statusId ? statusById.get(statusId)?.name : undefined;
    if (!name) return "the board";
    return String(id).startsWith(COLUMN_PREFIX)
      ? name
      : `${titleOf(id)} in ${name}`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${titleOf(active.id)} is over ${describe(over.id)}.`
        : `${titleOf(active.id)} is no longer over a column.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${titleOf(active.id)} was dropped on ${describe(over.id)}.`
        : `${titleOf(active.id)} was dropped.`,
    onDragCancel: ({ active }) => `Moving ${titleOf(active.id)} was cancelled.`,
  };

  function handleDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id));
    setDragging(saved);
  }

  function handleDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    setDragging((current) => {
      if (!current) return current;
      const from = containerOf(current, active.id);
      const to = containerOf(current, over.id);
      if (!from || !to || from === to) return current;
      const id = String(active.id);
      const target = current[to]!.filter((other) => other !== id);
      const overIndex = target.indexOf(String(over.id));
      target.splice(overIndex === -1 ? target.length : overIndex, 0, id);
      return {
        ...current,
        [from]: current[from]!.filter((other) => other !== id),
        [to]: target,
      };
    });
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    const current = dragging;
    setDragging(null);
    setActiveId(null);
    if (!over || !current) return;
    const id = String(active.id);
    const statusId = containerOf(current, id);
    if (!statusId) return;

    let list = current[statusId]!;
    if (containerOf(current, over.id) === statusId) {
      const from = list.indexOf(id);
      const to = list.indexOf(String(over.id));
      if (to !== -1 && from !== to) list = arrayMove(list, from, to);
    }
    const index = list.indexOf(id);
    const task = byId.get(id);
    if (!task) return;
    if (task.statusId === statusId && saved[statusId]?.indexOf(id) === index) {
      return;
    }
    onMove(id, { statusId, ...positionAt(list, index) });
  }

  const active = activeId ? byId.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      accessibility={{ announcements }}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={() => {
        setDragging(null);
        setActiveId(null);
      }}
    >
      <BoardColumns>
        {ordered.map((status) => {
          const ids = columns[status.id] ?? [];
          return (
            <BoardColumn key={status.id} status={status} ids={ids}>
              {ids.map((id) => {
                const task = byId.get(id);
                if (!task) return null;
                return (
                  <SortableTask
                    key={id}
                    task={task}
                    done={done.has(status.id)}
                    today={today}
                    statuses={ordered}
                    column={ids}
                    onMove={(input) => onMove(id, input)}
                    onOpen={() => onOpen(task)}
                    onDelete={() => onDelete(task)}
                  />
                );
              })}
            </BoardColumn>
          );
        })}
      </BoardColumns>
      <DragOverlay>
        {active ? (
          <div className="bg-card ring-foreground/20 flex gap-2 rounded-lg p-2.5 shadow-lg ring-1">
            <GripVerticalIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" />
            <TaskCardBody
              task={active}
              done={done.has(active.statusId)}
              today={today}
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function BoardColumn({
  status,
  ids,
  children,
}: {
  status: StatusJson;
  ids: string[];
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: columnId(status.id) });
  return (
    <section
      aria-label={status.name}
      className={cn(COLUMN_CLASS, "transition-colors", isOver && "bg-muted")}
    >
      <ColumnHeader status={status} count={ids.length} />
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex min-h-24 flex-col gap-2">
          {children}
          {ids.length === 0 ? (
            <li
              aria-hidden
              className="text-muted-foreground rounded-lg border border-dashed p-4 text-center text-xs"
            >
              Drop tasks here
            </li>
          ) : null}
        </ul>
      </SortableContext>
    </section>
  );
}

function SortableTask({
  task,
  done,
  today,
  statuses,
  column,
  onMove,
  onOpen,
  onDelete,
}: {
  task: TaskJson;
  done: boolean;
  today: string;
  statuses: StatusJson[];
  column: string[];
  onMove: (input: UpdateTaskInput) => void;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: transform
          ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)`
          : undefined,
        transition,
      }}
      className={cn(
        "bg-card ring-foreground/10 flex items-start gap-1 rounded-lg p-1.5 ring-1",
        isDragging && "opacity-40"
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag ${task.title}`}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 mt-0.5 cursor-grab touch-none rounded p-1 outline-none focus-visible:ring-[3px] active:cursor-grabbing"
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <button
        type="button"
        onClick={onOpen}
        className="focus-visible:ring-ring/50 min-w-0 flex-1 rounded py-1 text-left outline-none focus-visible:ring-[3px]"
      >
        <TaskCardBody task={task} done={done} today={today} />
      </button>
      <TaskMenu
        task={task}
        statuses={statuses}
        column={column}
        onMove={onMove}
        onOpen={onOpen}
        onDelete={onDelete}
      />
    </li>
  );
}
