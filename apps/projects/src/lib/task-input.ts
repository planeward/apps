import { z } from "zod";

import { isDateString } from "./due";

/**
 * Request schemas for projects, statuses and tasks, shared by the routes and
 * the UI. Names and enum values follow Planeward's projects module.
 */

export const PROJECT_COLORS = [
  "slate",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "violet",
  "pink",
] as const;
export type ProjectColor = (typeof PROJECT_COLORS)[number];

/** Planeward's `ProjectStatusType`. */
export const STATUS_TYPES = ["TODO", "IN_PROGRESS", "DONE"] as const;
export type StatusTypeValue = (typeof STATUS_TYPES)[number];

/** Planeward's `TaskPriority`. */
export const TASK_PRIORITIES = [
  "NO_PRIORITY",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
] as const;
export type TaskPriorityValue = (typeof TASK_PRIORITIES)[number];

export const MAX_ACTIVE_PROJECTS = 50;
export const MAX_TASKS_PER_PROJECT = 500;
export const MAX_STATUSES_PER_PROJECT = 12;

/** The columns every new project starts with. */
export const DEFAULT_STATUSES: readonly {
  name: string;
  type: StatusTypeValue;
  color: ProjectColor;
}[] = [
  { name: "To do", type: "TODO", color: "slate" },
  { name: "Doing", type: "IN_PROGRESS", color: "blue" },
  { name: "Done", type: "DONE", color: "green" },
];

export const projectNameSchema = z
  .string()
  .trim()
  .min(1, "Give the project a name.")
  .max(120, "Keep the name under 120 characters.");

const projectDescriptionSchema = z
  .string()
  .trim()
  .max(2000, "Keep the description under 2,000 characters.");

export const statusNameSchema = z
  .string()
  .trim()
  .min(1, "Give the column a name.")
  .max(40, "Keep the column name under 40 characters.");

export const taskTitleSchema = z
  .string()
  .trim()
  .min(1, "Give the task a title.")
  .max(200, "Keep the title under 200 characters.");

const taskDescriptionSchema = z
  .string()
  .max(5000, "Keep the description under 5,000 characters.");

/** `YYYY-MM-DD`, or null to clear. */
const dueDateSchema = z
  .string()
  .refine(isDateString, "Use a date like 2026-05-31.")
  .nullable();

export const idSchema = z.uuid();

const uniqueIds = (max: number) =>
  z
    .array(idSchema)
    .min(1)
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, "Duplicate id.");

export const createProjectSchema = z.object({
  name: projectNameSchema,
  description: projectDescriptionSchema.default(""),
  color: z.enum(PROJECT_COLORS).default("blue"),
});

/** `archived` sets or clears `archivedAt`. */
export const updateProjectSchema = z
  .object({
    name: projectNameSchema,
    description: projectDescriptionSchema,
    color: z.enum(PROJECT_COLORS),
    archived: z.boolean(),
    sharedWithStaff: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to change.");

export const reorderProjectsSchema = z.object({
  ids: uniqueIds(MAX_ACTIVE_PROJECTS),
});

export const createStatusSchema = z.object({
  name: statusNameSchema,
  color: z.enum(PROJECT_COLORS).default("slate"),
  type: z.enum(STATUS_TYPES).default("IN_PROGRESS"),
});

export const updateStatusSchema = z
  .object({
    name: statusNameSchema,
    color: z.enum(PROJECT_COLORS),
    type: z.enum(STATUS_TYPES),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to change.");

/** All of a project's status ids, in their new order. */
export const reorderStatusesSchema = z.object({
  ids: uniqueIds(MAX_STATUSES_PER_PROJECT),
});

/** Where a deleted status's tasks go; required when it still has tasks. */
export const deleteStatusSchema = z.object({
  moveTo: idSchema.optional(),
});

export const createTaskSchema = z.object({
  title: taskTitleSchema,
  description: taskDescriptionSchema.default(""),
  /** Defaults to the project's first status. */
  statusId: idSchema.optional(),
  priority: z.enum(TASK_PRIORITIES).default("NO_PRIORITY"),
  dueDate: dueDateSchema.default(null),
});

/**
 * Edit fields and/or move. A move is `{ statusId, afterId?, beforeId? }`:
 * the task goes into that status's column right after `afterId`, right
 * before `beforeId`, or at the end of the column when the status changes and
 * neither is given.
 */
export const updateTaskSchema = z
  .object({
    title: taskTitleSchema,
    description: taskDescriptionSchema,
    priority: z.enum(TASK_PRIORITIES),
    dueDate: dueDateSchema,
    statusId: idSchema,
    afterId: idSchema.nullable(),
    beforeId: idSchema.nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to change.")
  .refine(
    (value) =>
      value.statusId !== undefined || (!value.afterId && !value.beforeId),
    "A move needs a statusId."
  );

export const myTasksQuerySchema = z.object({
  range: z.enum(["overdue", "today", "week"]).catch("today"),
});

export type CreateProjectInput = z.input<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateStatusInput = z.input<typeof createStatusSchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;
export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
