import { Badge } from "@repo/ui/components/badge";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { cn } from "@repo/ui/lib/utils";

import { doneStatusIds } from "@/lib/board-state";
import { dueLabel, PRIORITY_BADGE, PRIORITY_LABEL } from "@/lib/display";
import type { StatusJson, TaskJson } from "@/lib/types";

import { ColorDot, StatusTypeIcon } from "./bits";

/** The List view: every task in one table, by due date (undated last), then board order. */
export function TaskList({
  statuses,
  tasks,
  today,
  onOpen,
  onToggleDone,
}: {
  statuses: StatusJson[];
  tasks: TaskJson[];
  today: string;
  onOpen: (task: TaskJson) => void;
  /** Omit for a read-only list. */
  onToggleDone?: (task: TaskJson, done: boolean) => void;
}) {
  const statusById = new Map(statuses.map((status) => [status.id, status]));
  const done = doneStatusIds(statuses);
  const sorted = [...tasks].sort((a, b) => {
    if (a.dueDate !== b.dueDate) {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    }
    const byStatus =
      (statusById.get(a.statusId)?.rank ?? 0) -
      (statusById.get(b.statusId)?.rank ?? 0);
    return byStatus || a.rank - b.rank;
  });

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <span className="sr-only">Done</span>
            </TableHead>
            <TableHead>Task</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Priority</TableHead>
            <TableHead>Due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((task) => {
            const isDone = done.has(task.statusId);
            const status = statusById.get(task.statusId);
            const due = dueLabel(task.dueDate, isDone, today);
            return (
              <TableRow key={task.id}>
                <TableCell>
                  <Checkbox
                    checked={isDone}
                    disabled={!onToggleDone}
                    aria-label={`Mark ${task.title} done`}
                    onCheckedChange={(checked) =>
                      onToggleDone?.(task, checked === true)
                    }
                  />
                </TableCell>
                <TableCell className="max-w-72">
                  <button
                    type="button"
                    onClick={() => onOpen(task)}
                    className={cn(
                      "truncate text-left font-medium hover:underline",
                      isDone && "text-muted-foreground line-through"
                    )}
                  >
                    {task.title}
                  </button>
                </TableCell>
                <TableCell>
                  {status ? (
                    <span className="flex items-center gap-1.5">
                      <ColorDot color={status.color} />
                      {status.name}
                      <StatusTypeIcon type={status.type} />
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>
                  {task.priority === "NO_PRIORITY" ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <Badge variant={PRIORITY_BADGE[task.priority]}>
                      {PRIORITY_LABEL[task.priority]}
                    </Badge>
                  )}
                </TableCell>
                <TableCell
                  className={cn(
                    due?.state === "overdue" && "text-destructive",
                    !due && "text-muted-foreground"
                  )}
                >
                  {due?.text ?? "—"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
