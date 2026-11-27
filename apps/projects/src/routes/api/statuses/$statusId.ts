import { createFileRoute } from "@tanstack/react-router";
import { and, eq, isNull, sql } from "drizzle-orm";

import { getDb, projectStatuses, tasks } from "@/db";
import { jsonError } from "@/lib/api";
import {
  archivedProject,
  columnOrder,
  duplicateName,
  findOwnedStatus,
  lockKey,
  notFound,
  ownerOf,
  parseBody,
  parseId,
  pgErrorCode,
  projectLockKey,
  projectStatusList,
  rankCase,
  statusJson,
  touchProject,
  UNIQUE_VIOLATION,
} from "@/lib/boards-server";
import { GAP } from "@/lib/ordering";
import { requireViewer } from "@/lib/planeward";
import { deleteStatusSchema, updateStatusSchema } from "@/lib/task-input";

/**
 * Needs `boards.use`. Rename, recolor or retype a column. Retyping into or
 * out of `DONE` completes or reopens its tasks, so `completedAt` always
 * follows the status type.
 */
async function PATCH(request: Request, statusId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const id = parseId(statusId);
  if (!id) return notFound("Column");
  const body = await parseBody(request, updateStatusSchema);
  if (!body.ok) return body.response;

  const found = await findOwnedStatus(ownerOf(viewer), id);
  if (!found) return notFound("Column");
  if (found.project.archivedAt) return archivedProject();
  const { project } = found;

  try {
    const status = await getDb().transaction(async (tx) => {
      await tx.execute(lockKey(projectLockKey(project.id)));
      const [current] = await tx
        .select()
        .from(projectStatuses)
        .where(
          and(
            eq(projectStatuses.id, id),
            eq(projectStatuses.projectId, project.id)
          )
        )
        .limit(1);
      if (!current) return null;

      const now = new Date();
      const [updated] = await tx
        .update(projectStatuses)
        .set({ ...body.data, updatedAt: now })
        .where(eq(projectStatuses.id, id))
        .returning();
      const wasDone = current.type === "DONE";
      const isDone = updated!.type === "DONE";
      if (wasDone !== isDone) {
        await tx
          .update(tasks)
          .set({ completedAt: isDone ? now : null, updatedAt: now })
          .where(
            and(
              eq(tasks.projectId, project.id),
              eq(tasks.statusId, id),
              ...(isDone ? [isNull(tasks.completedAt)] : [])
            )
          );
      }
      await touchProject(tx, project.id, viewer);
      return updated!;
    });
    if (!status) return notFound("Column");
    return Response.json({ data: statusJson(status) });
  } catch (error) {
    if (pgErrorCode(error) === UNIQUE_VIOLATION) return duplicateName();
    throw error;
  }
}

/**
 * Needs `boards.use`. Deletes a column. A project keeps at least one, and a
 * column that still has tasks needs `{ moveTo }`: another column of the same
 * project, whose end the tasks move to (409 without it).
 */
async function DELETE(request: Request, statusId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const id = parseId(statusId);
  if (!id) return notFound("Column");
  const body = await parseBody(request, deleteStatusSchema, {
    optional: true,
  });
  if (!body.ok) return body.response;
  const { moveTo } = body.data;

  const found = await findOwnedStatus(ownerOf(viewer), id);
  if (!found) return notFound("Column");
  if (found.project.archivedAt) return archivedProject();
  const { project } = found;

  const result = await getDb().transaction(async (tx) => {
    await tx.execute(lockKey(projectLockKey(project.id)));
    const statuses = await projectStatusList(project.id, tx);
    if (!statuses.some((status) => status.id === id)) {
      return { error: "not-found" as const };
    }
    if (statuses.length <= 1) return { error: "last" as const };

    // A `moveTo` must name another column of this project, even when unused.
    const target = moveTo
      ? statuses.find((status) => status.id === moveTo && status.id !== id)
      : undefined;
    if (moveTo && !target) return { error: "bad-target" as const };

    const moving = await columnOrder(tx, project.id, id);
    if (moving.length > 0) {
      if (!target) return { error: "has-tasks" as const };

      const column = await columnOrder(tx, project.id, target.id);
      const start = column.at(-1)?.rank ?? 0;
      const now = new Date();
      await tx
        .update(tasks)
        .set({
          statusId: target.id,
          rank: rankCase(
            tasks.id,
            moving.map((task, index) => ({
              id: task.id,
              rank: start + GAP * (index + 1),
            }))
          ),
          completedAt:
            target.type === "DONE"
              ? sql`coalesce(${tasks.completedAt}, ${now.toISOString()}::timestamptz)`
              : null,
          updatedAt: now,
        })
        .where(and(eq(tasks.projectId, project.id), eq(tasks.statusId, id)));
    }

    await tx.delete(projectStatuses).where(eq(projectStatuses.id, id));
    await touchProject(tx, project.id, viewer);
    return { moved: moving.length };
  });

  if ("error" in result) {
    switch (result.error) {
      case "not-found":
        return notFound("Column");
      case "last":
        return jsonError(409, "A project needs at least one column.");
      case "has-tasks":
        return jsonError(
          409,
          "This column still has tasks. Choose a column to move them to."
        );
      case "bad-target":
        return jsonError(
          400,
          "Move the tasks to another column of this project."
        );
    }
  }
  return Response.json({ data: { moved: result.moved } });
}

export const Route = createFileRoute("/api/statuses/$statusId")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.statusId),
      DELETE: ({ request, params }) => DELETE(request, params.statusId),
    },
  },
});
