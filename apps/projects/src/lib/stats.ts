import { isOverdue } from "./due";

export type ProjectStats = {
  done: number;
  total: number;
  /** Whole percent done, 0 for an empty project. */
  percent: number;
  /** Open tasks due before today. */
  overdue: number;
};

/** Add `percent` to counts the database already aggregated. */
export function withPercent(counts: {
  done: number;
  total: number;
  overdue: number;
}): ProjectStats {
  const percent =
    counts.total === 0 ? 0 : Math.round((counts.done / counts.total) * 100);
  return { ...counts, percent };
}

/**
 * Stats for a project from its tasks. `done` means the task's status has the
 * `DONE` type, whatever the column is called.
 */
export function projectStats(
  tasks: readonly { done: boolean; dueDate: string | null }[],
  today: string
): ProjectStats {
  return withPercent({
    total: tasks.length,
    done: tasks.filter((task) => task.done).length,
    overdue: tasks.filter((task) => isOverdue(task, today)).length,
  });
}
