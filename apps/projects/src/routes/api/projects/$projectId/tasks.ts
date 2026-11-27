import { createFileRoute } from "@tanstack/react-router";
import { count, eq } from "drizzle-orm";

import { getDb, tasks } from "@/db";
import { jsonError } from "@/lib/api";
import {
  archivedProject,
  columnOrder,
  findOwnedProject,
  lockKey,
  notFound,
  ownerOf,
  parseBody,
  parseId,
  projectLockKey,
  projectStatusList,
  projectTasks,
  taskJson,
  touchProject,
} from "@/lib/boards-server";
import { appendOrder } from "@/lib/ordering";
import { requireViewer } from "@/lib/planeward";
import { createTaskSchema, MAX_TASKS_PER_PROJECT } from "@/lib/task-input";

/** The tasks of one of the viewer's own projects. */
async function GET(request: Request, projectId: string) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const id = parseId(projectId);
  if (!id) return notFound("Project");

  const project = await findOwnedProject(ownerOf(auth.viewer), id);
  if (!project) return notFound("Project");
  const rows = await projectTasks(project.id);
  return Response.json({ data: rows.map(taskJson) });
}

/**
 * Needs `boards.use`. Adds a task at the end of `statusId`'s column (the
 * project's first column by default); 500 per project.
 */
async function POST(request: Request, projectId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const id = parseId(projectId);
  if (!id) return notFound("Project");
  const body = await parseBody(request, createTaskSchema);
  if (!body.ok) return body.response;
  const { statusId, ...fields } = body.data;

  const project = await findOwnedProject(ownerOf(viewer), id);
  if (!project) return notFound("Project");
  if (project.archivedAt) return archivedProject();

  const result = await getDb().transaction(async (tx) => {
    await tx.execute(lockKey(projectLockKey(project.id)));
    const [total] = await tx
      .select({ count: count() })
      .from(tasks)
      .where(eq(tasks.projectId, project.id));
    if ((total?.count ?? 0) >= MAX_TASKS_PER_PROJECT) {
      return { error: "limit" as const };
    }
    const statuses = await projectStatusList(project.id, tx);
    const status = statusId
      ? statuses.find((candidate) => candidate.id === statusId)
      : statuses[0];
    if (!status) return { error: "status" as const };

    const column = await columnOrder(tx, project.id, status.id);
    const [created] = await tx
      .insert(tasks)
      .values({
        installationId: project.installationId,
        projectId: project.id,
        statusId: status.id,
        ...fields,
        rank: appendOrder(column),
        completedAt: status.type === "DONE" ? new Date() : null,
      })
      .returning();
    await touchProject(tx, project.id, viewer);
    return { task: created! };
  });

  if ("error" in result) {
    return result.error === "limit"
      ? jsonError(
          409,
          `A project can have up to ${MAX_TASKS_PER_PROJECT} tasks.`
        )
      : jsonError(400, "That column isn't in this project.");
  }
  return Response.json({ data: taskJson(result.task) }, { status: 201 });
}

export const Route = createFileRoute("/api/projects/$projectId/tasks")({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.projectId),
      POST: ({ request, params }) => POST(request, params.projectId),
    },
  },
});
