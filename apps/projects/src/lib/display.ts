import { dueState, type DueState } from "./due";
import type {
  ProjectColor,
  StatusTypeValue,
  TaskPriorityValue,
} from "./task-input";

/** Display helpers shared by the experience and the dashboard. */

export const COLOR_SWATCH: Record<ProjectColor, string> = {
  slate: "bg-slate-500",
  red: "bg-red-500",
  orange: "bg-orange-500",
  amber: "bg-amber-500",
  green: "bg-green-600",
  teal: "bg-teal-500",
  blue: "bg-blue-500",
  violet: "bg-violet-500",
  pink: "bg-pink-500",
};

export const COLOR_LABEL: Record<ProjectColor, string> = {
  slate: "Slate",
  red: "Red",
  orange: "Orange",
  amber: "Amber",
  green: "Green",
  teal: "Teal",
  blue: "Blue",
  violet: "Violet",
  pink: "Pink",
};

export function swatch(color: string): string {
  return COLOR_SWATCH[color as ProjectColor] ?? COLOR_SWATCH.slate;
}

export const STATUS_TYPE_LABEL: Record<StatusTypeValue, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};

export const PRIORITY_LABEL: Record<TaskPriorityValue, string> = {
  NO_PRIORITY: "None",
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const PRIORITY_BADGE = {
  NO_PRIORITY: "outline",
  LOW: "blue",
  MEDIUM: "yellow",
  HIGH: "orange",
  URGENT: "red",
} as const satisfies Record<TaskPriorityValue, string>;

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDate(date: string): string {
  return DATE_FORMAT.format(new Date(`${date}T00:00:00Z`));
}

/** A short due label and its bucket; `done` tasks get no bucket. */
export function dueLabel(
  dueDate: string | null,
  done: boolean,
  today: string
): { text: string; state: DueState | null } | null {
  if (!dueDate) return null;
  const state = done ? null : dueState(dueDate, today);
  if (state === "today") return { text: "Due today", state };
  if (state === "overdue") {
    return { text: `Overdue · ${formatDate(dueDate)}`, state };
  }
  return { text: formatDate(dueDate), state };
}
