import { createFileRoute } from "@tanstack/react-router";
import { and, count, eq, max } from "drizzle-orm";

import { getDb, projects, tasks } from "@/db";
import { jsonError } from "@/lib/api";
import {
  findOwnedProject,
  isActive,
  lockKey,
  notFound,
  ownedBy,
  ownerLockKey,
  ownerOf,
  ownerSnapshot,
  parseBody,
  parseId,
  projectJson,
  statsFor,
} from "@/lib/boards-server";
import { GAP } from "@/lib/ordering";
import { requireViewer } from "@/lib/planeward";
import { MAX_ACTIVE_PROJECTS, updateProjectSchema } from "@/lib/task-input";

/** One of the viewer's own projects, with progress. */
async function GET(request: Request, projectId: string) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const id = parseId(projectId);
  if (!id) return notFound("Project");

  const project = await findOwnedProject(ownerOf(auth.viewer), id);
  if (!project) return notFound("Project");
  const stats = await statsFor([project.id]);
  return Response.json({ data: projectJson(project, stats.get(project.id)) });
}

/**
 * Needs `boards.use`. Rename, describe, recolor, switch Share with coaches,
 * and archive (`archived: true` sets `archivedAt`) or unarchive. Unarchiving
 * counts toward the active limit and puts the project at the end of the grid.
 */
async function PATCH(request: Request, projectId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const owner = ownerOf(viewer);
  const id = parseId(projectId);
  if (!id) return notFound("Project");
  const body = await parseBody(request, updateProjectSchema);
  if (!body.ok) return body.response;
  const { archived, ...fields } = body.data;

  const result = await getDb().transaction(async (tx) => {
    await tx.execute(lockKey(ownerLockKey(owner)));
    const [project] = await tx
      .select()
      .from(projects)
      .where(and(eq(projects.id, id), ownedBy(owner)))
      .limit(1);
    if (!project) return { error: "not-found" as const };

    let { rank, archivedAt } = project;
    if (archived === true && !archivedAt) archivedAt = new Date();
    if (archived === false && project.archivedAt) {
      const [active] = await tx
        .select({ count: count(), last: max(projects.rank) })
        .from(projects)
        .where(and(ownedBy(owner), isActive));
      if ((active?.count ?? 0) >= MAX_ACTIVE_PROJECTS) {
        return { error: "limit" as const };
      }
      archivedAt = null;
      rank = (active?.last ?? 0) + GAP;
    }

    const [updated] = await tx
      .update(projects)
      .set({
        ...fields,
        ...ownerSnapshot(viewer),
        rank,
        archivedAt,
        updatedAt: new Date(),
      })
      .where(and(eq(projects.id, id), ownedBy(owner)))
      .returning();
    return { project: updated! };
  });

  if ("error" in result) {
    return result.error === "not-found"
      ? notFound("Project")
      : jsonError(
          409,
          `You can have up to ${MAX_ACTIVE_PROJECTS} active projects. Archive one first.`
        );
  }
  const stats = await statsFor([result.project.id]);
  return Response.json({
    data: projectJson(result.project, stats.get(result.project.id)),
  });
}

/** Needs `boards.use`. Deletes the project with its statuses and tasks. */
async function DELETE(request: Request, projectId: string) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const id = parseId(projectId);
  if (!id) return notFound("Project");
  const owner = ownerOf(auth.viewer);

  const deleted = await getDb().transaction(async (tx) => {
    const project = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, id), ownedBy(owner)))
      .limit(1);
    if (project.length === 0) return false;
    // Tasks first: their status foreign key is ON DELETE RESTRICT, so the
    // statuses' cascade from the project mustn't meet a task still pointing
    // at them.
    await tx.delete(tasks).where(eq(tasks.projectId, id));
    await tx.delete(projects).where(and(eq(projects.id, id), ownedBy(owner)));
    return true;
  });
  if (!deleted) return notFound("Project");
  return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/projects/$projectId/")({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.projectId),
      PATCH: ({ request, params }) => PATCH(request, params.projectId),
      DELETE: ({ request, params }) => DELETE(request, params.projectId),
    },
  },
});
