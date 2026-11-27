import { createFileRoute } from "@tanstack/react-router";

import { getDb, projectStatuses } from "@/db";
import { jsonError } from "@/lib/api";
import {
  archivedProject,
  duplicateName,
  findOwnedProject,
  lockKey,
  notFound,
  ownerOf,
  parseBody,
  parseId,
  pgErrorCode,
  projectLockKey,
  projectStatusList,
  statusJson,
  touchProject,
  UNIQUE_VIOLATION,
} from "@/lib/boards-server";
import { appendOrder } from "@/lib/ordering";
import { requireViewer } from "@/lib/planeward";
import { createStatusSchema, MAX_STATUSES_PER_PROJECT } from "@/lib/task-input";

/**
 * The board columns of one of the viewer's own projects, in order. Reading
 * your own board needs only a valid viewer, like the other reads.
 */
async function GET(request: Request, projectId: string) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const id = parseId(projectId);
  if (!id) return notFound("Project");

  const project = await findOwnedProject(ownerOf(auth.viewer), id);
  if (!project) return notFound("Project");
  const rows = await projectStatusList(project.id);
  return Response.json({ data: rows.map(statusJson) });
}

/** Needs `boards.use`. Adds a column at the end; up to 12 per project. */
async function POST(request: Request, projectId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const id = parseId(projectId);
  if (!id) return notFound("Project");
  const body = await parseBody(request, createStatusSchema);
  if (!body.ok) return body.response;

  const project = await findOwnedProject(ownerOf(viewer), id);
  if (!project) return notFound("Project");
  if (project.archivedAt) return archivedProject();

  try {
    const status = await getDb().transaction(async (tx) => {
      await tx.execute(lockKey(projectLockKey(project.id)));
      const existing = await projectStatusList(project.id, tx);
      if (existing.length >= MAX_STATUSES_PER_PROJECT) return null;
      const [created] = await tx
        .insert(projectStatuses)
        .values({
          installationId: project.installationId,
          projectId: project.id,
          ...body.data,
          rank: appendOrder(existing),
        })
        .returning();
      await touchProject(tx, project.id, viewer);
      return created!;
    });
    if (!status) {
      return jsonError(
        409,
        `A project can have up to ${MAX_STATUSES_PER_PROJECT} columns.`
      );
    }
    return Response.json({ data: statusJson(status) }, { status: 201 });
  } catch (error) {
    if (pgErrorCode(error) === UNIQUE_VIOLATION) return duplicateName();
    throw error;
  }
}

export const Route = createFileRoute("/api/projects/$projectId/statuses/")({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.projectId),
      POST: ({ request, params }) => POST(request, params.projectId),
    },
  },
});
