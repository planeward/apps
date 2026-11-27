import { planMove } from "./ordering";
import type { UpdateTaskInput } from "./task-input";
import type { StatusJson, TaskJson } from "./types";

/**
 * Board state on the client: columns from the project's statuses, drop
 * positions, and optimistic edits.
 */

/** Statuses in board order. */
export function sortStatuses<T extends { rank: number }>(
  statuses: readonly T[]
): T[] {
  return [...statuses].sort((a, b) => a.rank - b.rank);
}

/** Tasks grouped by status id, each column in rank order. */
export function columnsOf<T extends { statusId: string; rank: number }>(
  statuses: readonly { id: string }[],
  tasks: readonly T[]
): Record<string, T[]> {
  const columns: Record<string, T[]> = Object.fromEntries(
    statuses.map((status) => [status.id, []])
  );
  for (const task of tasks) columns[task.statusId]?.push(task);
  for (const column of Object.values(columns)) {
    column.sort((a, b) => a.rank - b.rank);
  }
  return columns;
}

/** Ids of the `DONE`-type statuses. */
export function doneStatusIds(
  statuses: readonly { id: string; type: StatusJson["type"] }[]
): Set<string> {
  return new Set(
    statuses.filter((status) => status.type === "DONE").map((s) => s.id)
  );
}

/**
 * The move to send for a task now at `index` in `ids` (its column's final
 * order): after the task above it, or before the one below it.
 */
export function positionAt(
  ids: readonly string[],
  index: number
): { afterId?: string; beforeId?: string } {
  const above = ids[index - 1];
  if (above) return { afterId: above };
  const below = ids[index + 1];
  if (below) return { beforeId: below };
  return {};
}

/** Apply an edit or move to the cached tasks, the way the server will. */
export function applyTaskUpdate(
  tasks: TaskJson[],
  statuses: readonly StatusJson[],
  taskId: string,
  input: UpdateTaskInput
): TaskJson[] {
  const task = tasks.find((candidate) => candidate.id === taskId);
  if (!task) return tasks;
  const { afterId, beforeId, statusId, ...fields } = input;
  const target = statusId ?? task.statusId;
  const ranks = new Map<string, number>();
  if (afterId || beforeId || target !== task.statusId) {
    const column = tasks.filter((candidate) => candidate.statusId === target);
    const plan = planMove(column, taskId, { afterId, beforeId });
    if (plan) {
      ranks.set(taskId, plan.rank);
      for (const update of plan.updates) ranks.set(update.id, update.rank);
    }
  }
  const done = doneStatusIds(statuses);
  return tasks.map((candidate) => {
    const rank = ranks.get(candidate.id) ?? candidate.rank;
    if (candidate.id !== taskId) return { ...candidate, rank };
    return {
      ...candidate,
      ...fields,
      statusId: target,
      rank,
      completedAt: !done.has(target)
        ? null
        : (candidate.completedAt ?? new Date().toISOString()),
    };
  });
}
