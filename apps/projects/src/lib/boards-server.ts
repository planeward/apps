import { and, asc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { z } from "zod";

import type { Viewer } from "@repo/planeward/server";

import {
  getDb,
  projects,
  projectStatuses,
  tasks,
  type OwnerKind,
  type Project,
  type ProjectStatus,
  type Task,
} from "@/db";

import { jsonError } from "./api";
import { todayUtc } from "./due";
import type { Ordered } from "./ordering";
import { withPercent, type ProjectStats } from "./stats";
import { idSchema } from "./task-input";
import type { ProjectJson, StatusJson, TaskJson } from "./types";

/**
 * Server-side helpers for the project routes. Every lookup is scoped in SQL
 * by the installation and owner from the verified viewer token, so another
 * owner's id simply isn't found (404, never 403).
 */

export type Owner = {
  installationId: string;
  kind: OwnerKind;
  id: string;
};

/** A transaction, for helpers that run inside one. */
export type Tx = Parameters<
  Parameters<ReturnType<typeof getDb>["transaction"]>[0]
>[0];

/**
 * The viewer as an owner. `sub` is a community membership id for members and
 * a workspace membership id for staff, so the kind is part of the key.
 */
export function ownerOf(viewer: Viewer): Owner {
  return {
    installationId: viewer.installationId,
    kind: viewer.role === "admin" ? "staff" : "member",
    id: viewer.sub,
  };
}

/** `WHERE installation_id AND owner_kind AND owner_id` on projects. */
export function ownedBy(owner: Owner): SQL {
  return and(
    eq(projects.installationId, owner.installationId),
    eq(projects.ownerKind, owner.kind),
    eq(projects.ownerId, owner.id)
  )!;
}

/** Active (not archived) projects. */
export const isActive = isNull(projects.archivedAt);

/** Owner name and avatar, snapshotted on each write for the dashboard. */
export function ownerSnapshot(viewer: Viewer) {
  return { ownerName: viewer.name, ownerAvatar: viewer.avatar };
}

/** Bump the project's `updatedAt` and owner snapshot after a write inside it. */
export async function touchProject(tx: Tx, projectId: string, viewer: Viewer) {
  await tx
    .update(projects)
    .set({ ...ownerSnapshot(viewer), updatedAt: new Date() })
    .where(eq(projects.id, projectId));
}

export const notFound = (what: "Project" | "Task" | "Column") =>
  jsonError(404, `${what} not found.`);

export const duplicateName = () =>
  jsonError(409, "This project already has a column with that name.");

export const archivedProject = () =>
  jsonError(409, "This project is archived. Unarchive it to change it.");

/** Parse a path id; anything that isn't a uuid is a 404. */
export function parseId(value: string): string | null {
  const parsed = idSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Parse a JSON body with `schema`, or a 400 with the first issue. */
export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>,
  { optional = false }: { optional?: boolean } = {}
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const text = await request.text().catch(() => "");
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  } else if (optional) {
    json = {};
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonError(
        400,
        parsed.error.issues[0]?.message ?? "Invalid request."
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

/** The Postgres error code behind a failed query (drizzle wraps it in `cause`). */
export function pgErrorCode(error: unknown): string | undefined {
  for (let current = error; current;) {
    if (typeof current !== "object") return undefined;
    const code = (current as { code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export const UNIQUE_VIOLATION = "23505";
export const FOREIGN_KEY_VIOLATION = "23503";

export async function findOwnedProject(
  owner: Owner,
  projectId: string
): Promise<Project | null> {
  const [project] = await getDb()
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), ownedBy(owner)))
    .limit(1);
  return project ?? null;
}

/** A task with its project, only when the project is the owner's. */
export async function findOwnedTask(
  owner: Owner,
  taskId: string
): Promise<{ task: Task; project: Project } | null> {
  const [row] = await getDb()
    .select({ task: tasks, project: projects })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .where(
      and(
        eq(tasks.id, taskId),
        eq(tasks.installationId, owner.installationId),
        ownedBy(owner)
      )
    )
    .limit(1);
  return row ?? null;
}

/** A status with its project, only when the project is the owner's. */
export async function findOwnedStatus(
  owner: Owner,
  statusId: string
): Promise<{ status: ProjectStatus; project: Project } | null> {
  const [row] = await getDb()
    .select({ status: projectStatuses, project: projects })
    .from(projectStatuses)
    .innerJoin(projects, eq(projectStatuses.projectId, projects.id))
    .where(
      and(
        eq(projectStatuses.id, statusId),
        eq(projectStatuses.installationId, owner.installationId),
        ownedBy(owner)
      )
    )
    .limit(1);
  return row ?? null;
}

/**
 * Done (tasks in a `DONE`-type status), total and overdue counts per
 * project, computed by Postgres.
 */
export async function statsFor(
  projectIds: string[],
  today: string = todayUtc()
): Promise<Map<string, ProjectStats>> {
  const stats = new Map<string, ProjectStats>();
  if (projectIds.length === 0) return stats;
  const rows = await getDb()
    .select({
      projectId: tasks.projectId,
      total: sql<number>`count(*)::int`,
      done: sql<number>`(count(*) filter (where ${projectStatuses.type} = 'DONE'))::int`,
      overdue: sql<number>`(count(*) filter (where ${projectStatuses.type} <> 'DONE' and ${tasks.dueDate} < ${today}::date))::int`,
    })
    .from(tasks)
    .innerJoin(projectStatuses, eq(tasks.statusId, projectStatuses.id))
    .where(inArray(tasks.projectId, projectIds))
    .groupBy(tasks.projectId);
  for (const row of rows) stats.set(row.projectId, withPercent(row));
  return stats;
}

const EMPTY_STATS = withPercent({ done: 0, total: 0, overdue: 0 });

export function projectJson(
  project: Project,
  stats: ProjectStats = EMPTY_STATS
): ProjectJson {
  const {
    installationId: _installationId,
    ownerKind: _ownerKind,
    ownerId: _ownerId,
    ...rest
  } = project;
  return {
    ...rest,
    archivedAt: project.archivedAt?.toISOString() ?? null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    stats,
  };
}

/** `<kind>:<id>`, the dashboard's `?owner=` filter value for a project's owner. */
export function sharedOwnerKey(project: Project): string {
  return `${project.ownerKind}:${project.ownerId}`;
}

export function statusJson(status: ProjectStatus): StatusJson {
  const { installationId: _installationId, ...rest } = status;
  return {
    ...rest,
    createdAt: status.createdAt.toISOString(),
    updatedAt: status.updatedAt.toISOString(),
  };
}

export function taskJson(task: Task): TaskJson {
  const { installationId: _installationId, ...rest } = task;
  return {
    ...rest,
    completedAt: task.completedAt?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

/** A project's statuses in board order. */
export async function projectStatusList(
  projectId: string,
  db: Tx | ReturnType<typeof getDb> = getDb()
): Promise<ProjectStatus[]> {
  return db
    .select()
    .from(projectStatuses)
    .where(eq(projectStatuses.projectId, projectId))
    .orderBy(asc(projectStatuses.rank), asc(projectStatuses.createdAt));
}

/** A project's tasks, by status and rank. */
export async function projectTasks(projectId: string): Promise<Task[]> {
  return getDb()
    .select()
    .from(tasks)
    .where(eq(tasks.projectId, projectId))
    .orderBy(asc(tasks.statusId), asc(tasks.rank), asc(tasks.createdAt));
}

/** One status column's tasks as `{ id, rank }`, in order. */
export async function columnOrder(
  tx: Tx,
  projectId: string,
  statusId: string
): Promise<Ordered[]> {
  return tx
    .select({ id: tasks.id, rank: tasks.rank })
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), eq(tasks.statusId, statusId)))
    .orderBy(asc(tasks.rank), asc(tasks.createdAt));
}

/** `case id when … then rank end`, to rewrite many ranks in one UPDATE. */
export function rankCase(
  idColumn: typeof projects.id | typeof projectStatuses.id | typeof tasks.id,
  orders: readonly Ordered[]
): SQL {
  const cases = sql.join(
    orders.map(
      (order) => sql`when ${idColumn} = ${order.id} then ${order.rank}::int`
    ),
    sql` `
  );
  return sql`case ${cases} end`;
}

/** Serializes writes to one key (an owner's projects, a project's board). */
export function lockKey(key: string) {
  return sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

export function ownerLockKey(owner: Owner): string {
  return `projects:${owner.installationId}:${owner.kind}:${owner.id}`;
}

/** One lock for a project's statuses and tasks. */
export function projectLockKey(projectId: string): string {
  return `board:${projectId}`;
}
