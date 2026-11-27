import { createFileRoute } from "@tanstack/react-router";
import { and, eq, inArray } from "drizzle-orm";

import { getDb, projectStatuses, tasks } from "@/db";
import { jsonError } from "@/lib/api";
import {
  archivedProject,
  columnOrder,
  findOwnedTask,
  lockKey,
  notFound,
  ownerOf,
  parseBody,
  parseId,
  projectLockKey,
  rankCase,
  taskJson,
  touchProject,
} from "@/lib/boards-server";
import { planMove } from "@/lib/ordering";
import { requireViewer } from "@/lib/planeward";
import { updateTaskSchema } from "@/lib/task-input";

/**
 * Needs `boards.use`. Edits title, description, priority and due date, and
 * moves the task: `{ statusId, afterId?, beforeId? }` puts it in that
 * column right after `afterId` or right before `beforeId`, or at the end of
 * the column when only the status changes. The status must belong to the
 * task's project (also enforced by the composite foreign key).
 * `completedAt` is set on entering a `DONE`-type status and cleared on
 * leaving it.
 */
async function PATCH(request: Request, taskId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const id = parseId(taskId);
  if (!id) return notFound("Task");
  const body = await parseBody(request, updateTaskSchema);
  if (!body.ok) return body.response;
  const { afterId, beforeId, statusId, ...fields } = body.data;

  const found = await findOwnedTask(ownerOf(viewer), id);
  if (!found) return notFound("Task");
  if (found.project.archivedAt) return archivedProject();
  const { project } = found;

  const result = await getDb().transaction(async (tx) => {
    await tx.execute(lockKey(projectLockKey(project.id)));
    // Re-read under the lock: a concurrent move may have changed it.
    const [row] = await tx
      .select({ task: tasks, statusType: projectStatuses.type })
      .from(tasks)
      .innerJoin(projectStatuses, eq(tasks.statusId, projectStatuses.id))
      .where(and(eq(tasks.id, id), eq(tasks.projectId, project.id)))
      .limit(1);
    if (!row) return { error: "not-found" as const };
    const { task } = row;

    let targetType = row.statusType;
    if (statusId && statusId !== task.statusId) {
      const [target] = await tx
        .select({ type: projectStatuses.type })
        .from(projectStatuses)
        .where(
          and(
            eq(projectStatuses.id, statusId),
            eq(projectStatuses.projectId, project.id)
          )
        )
        .limit(1);
      if (!target) return { error: "bad-status" as const };
      targetType = target.type;
    }

    const target = statusId ?? task.statusId;
    let rank = task.rank;
    if (afterId || beforeId || target !== task.statusId) {
      const column = await columnOrder(tx, project.id, target);
      const plan = planMove(column, task.id, { afterId, beforeId });
      if (!plan) return { error: "bad-position" as const };
      if (plan.updates.length > 0) {
        await tx
          .update(tasks)
          .set({ rank: rankCase(tasks.id, plan.updates) })
          .where(
            and(
              eq(tasks.projectId, project.id),
              inArray(
                tasks.id,
                plan.updates.map((update) => update.id)
              )
            )
          );
      }
      rank = plan.rank;
    }

    const now = new Date();
    const completedAt =
      targetType !== "DONE" ? null : (task.completedAt ?? now);
    const [updated] = await tx
      .update(tasks)
      .set({ ...fields, statusId: target, rank, completedAt, updatedAt: now })
      .where(eq(tasks.id, task.id))
      .returning();
    await touchProject(tx, project.id, viewer);
    return { task: updated! };
  });

  if ("error" in result) {
    switch (result.error) {
      case "not-found":
        return notFound("Task");
      case "bad-status":
        return jsonError(400, "That column isn't in this project.");
      case "bad-position":
        return jsonError(400, "The task to move next to isn't in that column.");
    }
  }
  return Response.json({ data: taskJson(result.task) });
}

/** Needs `boards.use`. */
async function DELETE(request: Request, taskId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const id = parseId(taskId);
  if (!id) return notFound("Task");

  const found = await findOwnedTask(ownerOf(viewer), id);
  if (!found) return notFound("Task");
  if (found.project.archivedAt) return archivedProject();

  await getDb().transaction(async (tx) => {
    await tx
      .delete(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.projectId, found.project.id)));
    await touchProject(tx, found.project.id, viewer);
  });
  return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/tasks/$taskId")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.taskId),
      DELETE: ({ request, params }) => DELETE(request, params.taskId),
    },
  },
});
