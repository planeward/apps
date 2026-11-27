import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";

import { getDb, projectStatuses } from "@/db";
import { jsonError } from "@/lib/api";
import {
  archivedProject,
  findOwnedProject,
  lockKey,
  notFound,
  ownerOf,
  parseBody,
  parseId,
  projectLockKey,
  projectStatusList,
  rankCase,
  statusJson,
  touchProject,
} from "@/lib/boards-server";
import { reindex } from "@/lib/ordering";
import { requireViewer } from "@/lib/planeward";
import { reorderStatusesSchema } from "@/lib/task-input";

/**
 * Needs `boards.use`. `{ ids }` is every status of the project in its new
 * order; a list that doesn't match the project's statuses is a 400.
 */
async function POST(request: Request, projectId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const id = parseId(projectId);
  if (!id) return notFound("Project");
  const body = await parseBody(request, reorderStatusesSchema);
  if (!body.ok) return body.response;
  const { ids } = body.data;

  const project = await findOwnedProject(ownerOf(viewer), id);
  if (!project) return notFound("Project");
  if (project.archivedAt) return archivedProject();

  const statuses = await getDb().transaction(async (tx) => {
    await tx.execute(lockKey(projectLockKey(project.id)));
    const existing = await projectStatusList(project.id, tx);
    const known = new Set(existing.map((status) => status.id));
    if (
      ids.length !== existing.length ||
      !ids.every((statusId) => known.has(statusId))
    ) {
      return null;
    }
    await tx
      .update(projectStatuses)
      .set({ rank: rankCase(projectStatuses.id, reindex(ids)) })
      .where(eq(projectStatuses.projectId, project.id));
    await touchProject(tx, project.id, viewer);
    return projectStatusList(project.id, tx);
  });

  if (!statuses) {
    return jsonError(400, "Send every column of the project, in order.");
  }
  return Response.json({ data: statuses.map(statusJson) });
}

export const Route = createFileRoute(
  "/api/projects/$projectId/statuses/reorder"
)({
  server: {
    handlers: {
      POST: ({ request, params }) => POST(request, params.projectId),
    },
  },
});
