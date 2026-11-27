import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  EllipsisIcon,
  NotebookTextIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";

import { dueLabel, PRIORITY_BADGE, PRIORITY_LABEL } from "@/lib/display";
import type { UpdateTaskInput } from "@/lib/task-input";
import type { StatusJson, TaskJson } from "@/lib/types";

import { ColorDot, StatusTypeIcon } from "./bits";

/** A task's title, priority, due date and a description hint. */
export function TaskCardBody({
  task,
  done,
  today,
}: {
  task: TaskJson;
  /** The task's status has the `DONE` type. */
  done: boolean;
  today: string;
}) {
  const due = dueLabel(task.dueDate, done, today);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span
        className={cn(
          "text-sm font-medium break-words",
          done && "text-muted-foreground line-through"
        )}
      >
        {task.title}
      </span>
      {task.priority !== "NO_PRIORITY" || due || task.description ? (
        <span className="flex flex-wrap items-center gap-1.5">
          {task.priority !== "NO_PRIORITY" ? (
            <Badge variant={PRIORITY_BADGE[task.priority]}>
              {PRIORITY_LABEL[task.priority]}
            </Badge>
          ) : null}
          {due ? (
            <Badge
              variant={
                due.state === "overdue"
                  ? "red"
                  : due.state === "today"
                    ? "yellow"
                    : "outline"
              }
            >
              {due.text}
            </Badge>
          ) : null}
          {task.description ? (
            <NotebookTextIcon
              aria-label="Has a description"
              className="text-muted-foreground size-3.5"
            />
          ) : null}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The menu fallback for moving a task without dragging: to another column,
 * or up and down within its column.
 */
export function TaskMenu({
  task,
  statuses,
  column,
  onMove,
  onOpen,
  onDelete,
}: {
  task: TaskJson;
  /** The project's statuses in board order. */
  statuses: readonly StatusJson[];
  /** Ids in the task's column, in order. */
  column: readonly string[];
  onMove: (input: UpdateTaskInput) => void;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const index = column.indexOf(task.id);
  const previous = index > 0 ? column[index - 1] : undefined;
  const next = index >= 0 ? column[index + 1] : undefined;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Actions for ${task.title}`}
          >
            <EllipsisIcon />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onOpen}>
            <PencilIcon />
            Edit
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {statuses
            .filter((status) => status.id !== task.statusId)
            .map((status) => (
              <DropdownMenuItem
                key={status.id}
                onClick={() => onMove({ statusId: status.id })}
              >
                <ArrowRightIcon />
                <span className="truncate">Move to {status.name}</span>
              </DropdownMenuItem>
            ))}
          {previous ? (
            <DropdownMenuItem
              onClick={() =>
                onMove({ statusId: task.statusId, beforeId: previous })
              }
            >
              <ArrowUpIcon />
              Move up
            </DropdownMenuItem>
          ) : null}
          {next ? (
            <DropdownMenuItem
              onClick={() => onMove({ statusId: task.statusId, afterId: next })}
            >
              <ArrowDownIcon />
              Move down
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2Icon />
            Delete
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A column's name, color, type and task count. */
export function ColumnHeader({
  status,
  count,
}: {
  status: StatusJson;
  count: number;
}) {
  return (
    <h3 className="flex items-center gap-2 px-1 text-sm font-medium">
      <ColorDot color={status.color} />
      <span className="min-w-0 truncate">{status.name}</span>
      <StatusTypeIcon type={status.type} />
      <span className="text-muted-foreground ml-auto tabular-nums">
        {count}
      </span>
    </h3>
  );
}

/** Board columns side by side, scrolling sideways when there are many. */
export function BoardColumns({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-2">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        {children}
      </div>
    </div>
  );
}

export const COLUMN_CLASS =
  "bg-muted/50 flex flex-col gap-2 rounded-xl p-2 md:w-72 md:shrink-0";
