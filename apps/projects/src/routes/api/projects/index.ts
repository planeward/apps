import { createFileRoute } from "@tanstack/react-router";
import { and, asc, count, desc, isNotNull, max } from "drizzle-orm";

import { getDb, projects, projectStatuses } from "@/db";
import { jsonError } from "@/lib/api";
import {
  isActive,
  lockKey,
  ownedBy,
  ownerLockKey,
  ownerOf,
  ownerSnapshot,
  parseBody,
  projectJson,
  statsFor,
} from "@/lib/boards-server";
import { GAP, reindex } from "@/lib/ordering";
import { requireViewer } from "@/lib/planeward";
import {
  createProjectSchema,
  DEFAULT_STATUSES,
  MAX_ACTIVE_PROJECTS,
} from "@/lib/task-input";

/**
 * The viewer's own projects with progress: active ones in grid order, or
 * archived ones (`?archived=true`) most recently changed first.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const owner = ownerOf(auth.viewer);
  const archived = new URL(request.url).searchParams.get("archived") === "true";

  const rows = await getDb()
    .select()
    .from(projects)
    .where(
      and(ownedBy(owner), archived ? isNotNull(projects.archivedAt) : isActive)
    )
    .orderBy(
      ...(archived ? [desc(projects.archivedAt)] : [asc(projects.rank)])
    );
  const stats = await statsFor(rows.map((row) => row.id));
  return Response.json({
    data: rows.map((row) => projectJson(row, stats.get(row.id))),
  });
}

/**
 * Needs `boards.use`. Up to 50 active projects per owner, added at the end,
 * each starting with To do, Doing and Done columns.
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const owner = ownerOf(viewer);
  const body = await parseBody(request, createProjectSchema);
  if (!body.ok) return body.response;

  const project = await getDb().transaction(async (tx) => {
    await tx.execute(lockKey(ownerLockKey(owner)));
    const [active] = await tx
      .select({ count: count(), last: max(projects.rank) })
      .from(projects)
      .where(and(ownedBy(owner), isActive));
    if ((active?.count ?? 0) >= MAX_ACTIVE_PROJECTS) return null;
    // Installation and owner come from the verified token, never the body.
    const [created] = await tx
      .insert(projects)
      .values({
        installationId: owner.installationId,
        ownerKind: owner.kind,
        ownerId: owner.id,
        ...ownerSnapshot(viewer),
        ...body.data,
        rank: (active?.last ?? 0) + GAP,
      })
      .returning();
    const ranks = reindex(DEFAULT_STATUSES.map((status) => status.name));
    await tx.insert(projectStatuses).values(
      DEFAULT_STATUSES.map((status, index) => ({
        installationId: owner.installationId,
        projectId: created!.id,
        ...status,
        rank: ranks[index]!.rank,
      }))
    );
    return created!;
  });

  if (!project) {
    return jsonError(
      409,
      `You can have up to ${MAX_ACTIVE_PROJECTS} active projects. Archive one first.`
    );
  }
  return Response.json({ data: projectJson(project) }, { status: 201 });
}

export const Route = createFileRoute("/api/projects/")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      POST: ({ request }) => POST(request),
    },
  },
});
