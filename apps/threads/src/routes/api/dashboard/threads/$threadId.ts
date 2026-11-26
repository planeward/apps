import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";

import { getDb, threads } from "@/db";
import { jsonError } from "@/lib/api";
import { deleteUploadsFor } from "@/lib/images-server";
import { requireViewer } from "@/lib/planeward";
import {
  moderationSchema,
  moderationUpdate,
  parseBody,
  uuidSchema,
} from "@/lib/threads-server";

/** Staff: pin or lock any thread in the installation (`moderation.manage`). */
async function PATCH(request: Request, threadId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "moderation.manage",
  });
  if (!auth.ok) return auth.response;
  const id = uuidSchema.safeParse(threadId);
  if (!id.success) return jsonError(404, "Thread not found.");

  const body = await parseBody(request, moderationSchema);
  if (!body.ok) return body.response;

  const updated = await getDb()
    .update(threads)
    .set(moderationUpdate(body.data))
    .where(
      and(
        eq(threads.id, id.data),
        eq(threads.installationId, auth.viewer.installationId)
      )
    )
    .returning({ id: threads.id });
  if (updated.length === 0) return jsonError(404, "Thread not found.");
  return new Response(null, { status: 204 });
}

/** Staff: delete a thread with its comments and reactions (`moderation.manage`). */
async function DELETE(request: Request, threadId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "moderation.manage",
  });
  if (!auth.ok) return auth.response;
  const id = uuidSchema.safeParse(threadId);
  if (!id.success) return jsonError(404, "Thread not found.");

  const [thread] = await getDb()
    .select({ id: threads.id })
    .from(threads)
    .where(
      and(
        eq(threads.id, id.data),
        eq(threads.installationId, auth.viewer.installationId)
      )
    )
    .limit(1);
  if (!thread) return jsonError(404, "Thread not found.");

  await deleteUploadsFor({ threadId: thread.id });
  const deleted = await getDb()
    .delete(threads)
    .where(
      and(
        eq(threads.id, id.data),
        eq(threads.installationId, auth.viewer.installationId)
      )
    )
    .returning({ id: threads.id });
  if (deleted.length === 0) return jsonError(404, "Thread not found.");
  return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/dashboard/threads/$threadId")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.threadId),
      DELETE: ({ request, params }) => DELETE(request, params.threadId),
    },
  },
});
