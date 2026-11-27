/**
 * Due-date buckets. Due dates are calendar dates (`YYYY-MM-DD`) and "today"
 * is the UTC date, so a member far from UTC can see a task flip to overdue a
 * few hours early or late. A per-installation timezone is a possible later
 * option; it would replace `todayUtc` here.
 */

export type DueRange = "overdue" | "today" | "week";
export type DueState = DueRange | "later";

export const DUE_RANGES: readonly DueRange[] = ["overdue", "today", "week"];

/** Days after today that count as "this week". */
export const WEEK_DAYS = 7;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date in `YYYY-MM-DD` form. */
export function isDateString(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && toDateString(date) === value;
}

function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today's UTC date as `YYYY-MM-DD`. */
export function todayUtc(now: Date = new Date()): string {
  return toDateString(now);
}

/** `date` plus `days` calendar days. */
export function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return toDateString(next);
}

/**
 * Inclusive date bounds for a My tasks range: overdue is before today,
 * today is today, and this week is the 7 days after today.
 */
export function rangeBounds(
  range: DueRange,
  today: string
): { from: string | null; to: string } {
  switch (range) {
    case "overdue":
      return { from: null, to: addDays(today, -1) };
    case "today":
      return { from: today, to: today };
    case "week":
      return { from: addDays(today, 1), to: addDays(today, WEEK_DAYS) };
  }
}

/** Which bucket an open task's due date falls in; `null` without a date. */
export function dueState(
  dueDate: string | null,
  today: string
): DueState | null {
  if (!dueDate) return null;
  if (dueDate < today) return "overdue";
  if (dueDate === today) return "today";
  if (dueDate <= addDays(today, WEEK_DAYS)) return "week";
  return "later";
}

/** Open (not in a `DONE` status) and due before today. */
export function isOverdue(
  task: { done: boolean; dueDate: string | null },
  today: string
): boolean {
  return !task.done && dueState(task.dueDate, today) === "overdue";
}
