import { createFileRoute } from "@tanstack/react-router";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { comments, getDb, reactions } from "@/db";
import { jsonError } from "@/lib/api";
import { requireViewer } from "@/lib/planeward";
import { REACTION_EMOJI } from "@/lib/reactions";
import { findThread, parseBody, requireChannel } from "@/lib/threads-server";

const toggleSchema = z.object({
  threadId: z.uuid(),
  commentId: z.uuid().nullable().optional(),
  emoji: z.enum(REACTION_EMOJI, "Pick one of the reactions."),
});

/**
 * Toggle the viewer's emoji on a thread or one of its comments. Needs the
 * community permission `reactions.add`. Returns whether it is now on.
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, { permission: "reactions.add" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;

  const body = await parseBody(request, toggleSchema);
  if (!body.ok) return body.response;
  const { threadId, emoji } = body.data;
  const commentId = body.data.commentId ?? null;

  const thread = await findThread(
    viewer.installationId,
    channel.channelId,
    threadId
  );
  if (!thread) return jsonError(404, "Thread not found.");

  const db = getDb();
  if (commentId) {
    const [comment] = await db
      .select({ id: comments.id })
      .from(comments)
      .where(and(eq(comments.id, commentId), eq(comments.threadId, thread.id)))
      .limit(1);
    if (!comment) return jsonError(404, "Comment not found.");
  }

  const removed = await db
    .delete(reactions)
    .where(
      and(
        eq(reactions.threadId, thread.id),
        commentId
          ? eq(reactions.commentId, commentId)
          : isNull(reactions.commentId),
        eq(reactions.memberId, viewer.sub),
        eq(reactions.emoji, emoji)
      )
    )
    .returning({ id: reactions.id });
  if (removed.length > 0) return Response.json({ data: { reacted: false } });

  await db
    .insert(reactions)
    .values({ threadId: thread.id, commentId, memberId: viewer.sub, emoji })
    .onConflictDoNothing();
  return Response.json({ data: { reacted: true } });
}

export const Route = createFileRoute("/api/reactions")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
