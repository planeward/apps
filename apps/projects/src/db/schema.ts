import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { STATUS_TYPES, TASK_PRIORITIES } from "../lib/task-input";

/** One row per Planeward installation, keyed by installationId. */
export const installations = pgTable("installations", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  workspaceName: text("workspace_name").notNull(),
  grantedPermissions: text("granted_permissions").array().notNull().default([]),
  installedAt: timestamp("installed_at", { withTimezone: true }).notNull(),
  uninstalledAt: timestamp("uninstalled_at", { withTimezone: true }),
});

/** Webhook delivery log; the primary key dedupes `x-planeward-delivery`. */
export const webhookDeliveries = pgTable("webhook_deliveries", {
  deliveryId: text("delivery_id").primaryKey(),
  event: text("event").notNull(),
  installationId: text("installation_id").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * `member` for a community membership id, `staff` for a workspace membership
 * id: the viewer token's `sub` comes from one of two namespaces.
 */
export const ownerKind = pgEnum("owner_kind", ["member", "staff"]);
/** Planeward's `ProjectStatusType`. */
export const projectStatusType = pgEnum("project_status_type", STATUS_TYPES);
/** Planeward's `TaskPriority`. */
export const taskPriority = pgEnum("task_priority", TASK_PRIORITIES);

/**
 * A member's (or staff member's) own project, shaped like Planeward's
 * `Project`. Community-wide: keyed by installation and owner, not channel, so
 * it shows in every app channel and survives channel removal and uninstall.
 * `ownerName`/`ownerAvatar` are snapshotted from the claims on each write,
 * for the dashboard. `archivedAt` null means active.
 */
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    ownerKind: ownerKind("owner_kind").notNull(),
    ownerId: text("owner_id").notNull(),
    ownerName: text("owner_name").notNull(),
    ownerAvatar: text("owner_avatar"),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    color: text("color").notNull(),
    rank: integer("rank").notNull(),
    sharedWithStaff: boolean("shared_with_staff").notNull().default(false),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("projects_owner_idx").on(
      table.installationId,
      table.ownerKind,
      table.ownerId,
      table.archivedAt,
      table.rank
    ),
    index("projects_shared_idx")
      .on(table.installationId, table.updatedAt)
      .where(sql`${table.sharedWithStaff}`),
  ]
);

/**
 * A project's board columns, like Planeward's `ProjectStatus`. `type` says
 * what a column means (`DONE` columns complete their tasks). `rank` is a
 * gapped integer (see `src/lib/ordering.ts`).
 */
export const projectStatuses = pgTable(
  "project_statuses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull(),
    type: projectStatusType("type").notNull().default("IN_PROGRESS"),
    rank: integer("rank").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("project_statuses_project_name_unique").on(
      table.projectId,
      table.name
    ),
    // The target of tasks' composite foreign key.
    unique("project_statuses_id_project_unique").on(table.id, table.projectId),
    index("project_statuses_project_rank_idx").on(table.projectId, table.rank),
  ]
);

/**
 * A task in a project, like Planeward's `Task`. `(status_id, project_id)`
 * references `project_statuses(id, project_id)`, so a task can only use a
 * status from its own project, and a status with tasks can't be deleted.
 * `rank` is a gapped integer within its status. `dueDate` is a calendar date
 * (UTC). `completedAt` is set while the task is in a `DONE` status.
 */
export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    statusId: uuid("status_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    priority: taskPriority("priority").notNull().default("NO_PRIORITY"),
    dueDate: date("due_date", { mode: "string" }),
    rank: integer("rank").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "tasks_status_project_fk",
      columns: [table.statusId, table.projectId],
      foreignColumns: [projectStatuses.id, projectStatuses.projectId],
    }).onDelete("restrict"),
    index("tasks_project_status_rank_idx").on(
      table.projectId,
      table.statusId,
      table.rank
    ),
    index("tasks_installation_due_idx").on(table.installationId, table.dueDate),
  ]
);

export type Installation = typeof installations.$inferSelect;
export type NewInstallation = typeof installations.$inferInsert;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type ProjectStatus = typeof projectStatuses.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type OwnerKind = (typeof ownerKind.enumValues)[number];
export type ProjectStatusType = (typeof projectStatusType.enumValues)[number];
export type TaskPriority = (typeof taskPriority.enumValues)[number];
