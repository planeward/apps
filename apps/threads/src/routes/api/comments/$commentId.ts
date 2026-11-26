import { createFileRoute } from "@tanstack/react-router";
import { and, eq, sql } from "drizzle-orm";

import { comments, getDb, threads } from "@/db";
import { jsonError } from "@/lib/api";
import {
  attachUploads,
  canAttachUploads,
  deleteUploadsFor,
  releaseUnusedUploads,
} from "@/lib/images-server";
import {
  addedMentions,
  commentMentionIds,
  resolveMentions,
} from "@/lib/mentions";
import { planMentionNotifications, sendNotifications } from "@/lib/notify";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import {
  commentInputSchema,
  hasPermission,
  memberLookup,
  parseBody,
  requireChannel,
  uuidSchema,
} from "@/lib/threads-server";

/** A comment and its thread, in the viewer's installation and channel. */
async function findComment(
  installationId: string,
  channelId: string,
  commentId: string
) {
  const [row] = await getDb()
    .select({ comment: comments, thread: threads })
    .from(comments)
    .innerJoin(threads, eq(threads.id, comments.threadId))
    .where(
      and(
        eq(comments.id, commentId),
        eq(comments.installationId, installationId),
        eq(comments.channelId, channelId)
      )
    )
    .limit(1);
  return row ?? null;
}

/** Edit your own comment: needs `comments.create` and authorship. */
async function PATCH(request: Request, commentId: string) {
  const auth = await requireViewer(request, { permission: "comments.create" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const id = uuidSchema.safeParse(commentId);
  if (!id.success) return jsonError(404, "Comment not found.");

  const found = await findComment(
    viewer.installationId,
    channel.channelId,
    id.data
  );
  if (!found) return jsonError(404, "Comment not found.");
  if (found.comment.authorId !== viewer.sub) {
    return jsonError(403, "You can only edit your own comments.");
  }
  if (found.thread.lockedAt && !hasPermission(viewer, "threads.moderate")) {
    return jsonError(403, "This thread is locked.");
  }

  const body = await parseBody(request, commentInputSchema);
  if (!body.ok) return body.response;
  const imageTarget = {
    threadId: found.thread.id,
    commentId: found.comment.id,
  };
  if (
    !(await canAttachUploads(
      viewer,
      channel.channelId,
      body.data.imageIds,
      imageTarget
    ))
  ) {
    return jsonError(400, "An image is missing. Upload it again.");
  }
  const mentions = await resolveMentions(
    commentMentionIds(body.data.body),
    memberLookup(viewer)
  );

  await getDb()
    .update(comments)
    .set({ body: body.data.body, mentions, editedAt: new Date() })
    .where(eq(comments.id, found.comment.id));
  await attachUploads(body.data.imageIds, imageTarget);
  await releaseUnusedUploads(imageTarget, body.data.imageIds);

  await sendNotifications(
    planMentionNotifications({
      thread: found.thread,
      postId: found.comment.id,
      actor: { id: viewer.sub, name: viewer.name },
      mentionedIds: addedMentions(found.comment.mentions, mentions).map(
        (mention) => mention.id
      ),
    }),
    (input) => planewardForViewer(viewer).community.notifications.send(input)
  );

  return new Response(null, { status: 204 });
}

/**
 * Delete a comment: your own (with `comments.create`), or any in the channel
 * with `threads.moderate`.
 */
async function DELETE(request: Request, commentId: string) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const id = uuidSchema.safeParse(commentId);
  if (!id.success) return jsonError(404, "Comment not found.");

  const found = await findComment(
    viewer.installationId,
    channel.channelId,
    id.data
  );
  if (!found) return jsonError(404, "Comment not found.");

  const isAuthor =
    found.comment.authorId === viewer.sub &&
    hasPermission(viewer, "comments.create");
  if (!isAuthor && !hasPermission(viewer, "threads.moderate")) {
    return jsonError(403, "You can't delete this comment.");
  }

  await deleteUploadsFor({ commentId: found.comment.id });
  await getDb().transaction(async (tx) => {
    const deleted = await tx
      .delete(comments)
      .where(eq(comments.id, found.comment.id))
      .returning({ id: comments.id });
    if (deleted.length === 0) return;
    await tx
      .update(threads)
      .set({ commentCount: sql`greatest(${threads.commentCount} - 1, 0)` })
      .where(eq(threads.id, found.thread.id));
  });
  return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/comments/$commentId")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.commentId),
      DELETE: ({ request, params }) => DELETE(request, params.commentId),
    },
  },
});
