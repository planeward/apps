import { createFileRoute } from "@tanstack/react-router";
import { eq, sql } from "drizzle-orm";

import { comments, getDb, threads } from "@/db";
import { jsonError } from "@/lib/api";
import { attachUploads, canAttachUploads } from "@/lib/images-server";
import { commentMentionIds, resolveMentions } from "@/lib/mentions";
import { planCommentNotifications, sendNotifications } from "@/lib/notify";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import {
  commenterIds,
  commentInputSchema,
  findThread,
  hasPermission,
  memberLookup,
  parseBody,
  rememberAuthor,
  requireChannel,
  uuidSchema,
} from "@/lib/threads-server";

/**
 * Needs the community permission `comments.create`. A locked thread takes
 * comments only from viewers with `threads.moderate`.
 */
async function POST(request: Request, threadId: string) {
  const auth = await requireViewer(request, { permission: "comments.create" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const id = uuidSchema.safeParse(threadId);
  if (!id.success) return jsonError(404, "Thread not found.");

  const thread = await findThread(
    viewer.installationId,
    channel.channelId,
    id.data
  );
  if (!thread) return jsonError(404, "Thread not found.");
  if (thread.lockedAt && !hasPermission(viewer, "threads.moderate")) {
    return jsonError(403, "This thread is locked.");
  }

  const body = await parseBody(request, commentInputSchema);
  if (!body.ok) return body.response;
  if (
    !(await canAttachUploads(
      viewer,
      channel.channelId,
      body.data.imageIds,
      null
    ))
  ) {
    return jsonError(400, "An image is missing. Upload it again.");
  }

  const mentions = await resolveMentions(
    commentMentionIds(body.data.body),
    memberLookup(viewer)
  );

  const comment = await getDb().transaction(async (tx) => {
    const [inserted] = await tx
      .insert(comments)
      .values({
        threadId: thread.id,
        installationId: viewer.installationId,
        channelId: channel.channelId,
        authorId: viewer.sub,
        authorName: viewer.name,
        body: body.data.body,
        mentions,
      })
      .returning();
    await tx
      .update(threads)
      .set({
        commentCount: sql`${threads.commentCount} + 1`,
        lastActivityAt: inserted!.createdAt,
      })
      .where(eq(threads.id, thread.id));
    return inserted!;
  });
  await attachUploads(body.data.imageIds, {
    threadId: thread.id,
    commentId: comment.id,
  });

  await Promise.all([
    rememberAuthor(viewer),
    sendNotifications(
      planCommentNotifications({
        thread,
        threadAuthorId: thread.authorId,
        earlierCommenterIds: await commenterIds(thread.id, comment.id),
        commentId: comment.id,
        actor: { id: viewer.sub, name: viewer.name },
        mentionedIds: mentions.map((mention) => mention.id),
      }),
      (input) => planewardForViewer(viewer).community.notifications.send(input)
    ),
  ]);

  return Response.json({ data: { id: comment.id } }, { status: 201 });
}

export const Route = createFileRoute("/api/threads/$threadId/comments")({
  server: {
    handlers: {
      POST: ({ request, params }) => POST(request, params.threadId),
    },
  },
});
