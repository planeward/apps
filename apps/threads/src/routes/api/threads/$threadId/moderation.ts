import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";

import { getDb, threads } from "@/db";
import { jsonError } from "@/lib/api";
import { requireViewer } from "@/lib/planeward";
import {
  moderationSchema,
  moderationUpdate,
  parseBody,
  requireChannel,
  uuidSchema,
} from "@/lib/threads-server";

/** Pin or lock a thread in the viewer's channel: needs `threads.moderate`. */
async function PATCH(request: Request, threadId: string) {
  const auth = await requireViewer(request, { permission: "threads.moderate" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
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
        eq(threads.installationId, viewer.installationId),
        eq(threads.channelId, channel.channelId)
      )
    )
    .returning({ id: threads.id });
  if (updated.length === 0) return jsonError(404, "Thread not found.");
  return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/threads/$threadId/moderation")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.threadId),
    },
  },
});
