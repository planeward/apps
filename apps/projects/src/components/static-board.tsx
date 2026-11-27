import { columnsOf, doneStatusIds, sortStatuses } from "@/lib/board-state";
import type { StatusJson, TaskJson } from "@/lib/types";

import {
  BoardColumns,
  COLUMN_CLASS,
  ColumnHeader,
  TaskCardBody,
} from "./task-card";

/** A read-only board: archived projects, viewers without `boards.use`, and coaches. */
export function StaticBoard({
  statuses,
  tasks,
  today,
  onOpen,
}: {
  statuses: StatusJson[];
  tasks: TaskJson[];
  today: string;
  onOpen?: (task: TaskJson) => void;
}) {
  const ordered = sortStatuses(statuses);
  const columns = columnsOf(ordered, tasks);
  const done = doneStatusIds(statuses);
  return (
    <BoardColumns>
      {ordered.map((status) => (
        <section
          key={status.id}
          aria-label={status.name}
          className={COLUMN_CLASS}
        >
          <ColumnHeader
            status={status}
            count={columns[status.id]?.length ?? 0}
          />
          <ul className="flex min-h-16 flex-col gap-2">
            {columns[status.id]?.map((task) => (
              <li
                key={task.id}
                className="bg-card ring-foreground/10 rounded-lg p-2.5 ring-1"
              >
                {onOpen ? (
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => onOpen(task)}
                  >
                    <TaskCardBody
                      task={task}
                      done={done.has(task.statusId)}
                      today={today}
                    />
                  </button>
                ) : (
                  <TaskCardBody
                    task={task}
                    done={done.has(task.statusId)}
                    today={today}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </BoardColumns>
  );
}
