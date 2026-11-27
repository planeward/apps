import { createFileRoute } from "@tanstack/react-router";
import { and, inArray } from "drizzle-orm";

import { getDb, projects } from "@/db";
import {
  isActive,
  lockKey,
  notFound,
  ownedBy,
  ownerLockKey,
  ownerOf,
  ownerSnapshot,
  parseBody,
  rankCase,
} from "@/lib/boards-server";
import { reindex } from "@/lib/ordering";
import { requireViewer } from "@/lib/planeward";
import { reorderProjectsSchema } from "@/lib/task-input";

/**
 * Needs `boards.use`. `{ ids }` is the new order of the viewer's active
 * projects; any id that isn't one of them is a 404 and nothing changes.
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, { permission: "boards.use" });
  if (!auth.ok) return auth.response;
  const owner = ownerOf(auth.viewer);
  const body = await parseBody(request, reorderProjectsSchema);
  if (!body.ok) return body.response;
  const { ids } = body.data;

  const ok = await getDb().transaction(async (tx) => {
    await tx.execute(lockKey(ownerLockKey(owner)));
    const owned = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(and(ownedBy(owner), isActive, inArray(projects.id, ids)));
    if (owned.length !== ids.length) return false;

    await tx
      .update(projects)
      .set({
        rank: rankCase(projects.id, reindex(ids)),
        ...ownerSnapshot(auth.viewer),
      })
      .where(and(ownedBy(owner), inArray(projects.id, ids)));
    return true;
  });

  if (!ok) return notFound("Project");
  return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/projects/reorder")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
