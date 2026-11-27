import { createFileRoute } from "@tanstack/react-router";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { applyMentionNames, parseRichContent } from "@repo/rich-text/content";

import { comments, getDb, threads } from "@/db";
import { jsonError } from "@/lib/api";
import { MAX_THREAD_IMAGES } from "@/lib/images";
import {
  attachUploads,
  canAttachUploads,
  deleteUploadsFor,
  releaseUnusedUploads,
  threadImageUrls,
} from "@/lib/images-server";
import { addedMentions, resolveMentions } from "@/lib/mentions";
import { planMentionNotifications, sendNotifications } from "@/lib/notify";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import {
  findThread,
  hasPermission,
  memberLookup,
  parseBody,
  reactionSummaries,
  requireChannel,
  resolveAvatars,
  threadTitleSchema,
  uuidSchema,
} from "@/lib/threads-server";
import type { ThreadDetailJson } from "@/lib/types";

const editThreadSchema = z.object({
  title: threadTitleSchema,
  content: z.unknown(),
});

function iso(date: Date | null): string | null {
  return date?.toISOString() ?? null;
}

/** The thread, its comments (oldest first) and their reactions. */
async function GET(request: Request, threadId: string) {
  const auth = await requireViewer(request);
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

  const rows = await getDb()
    .select()
    .from(comments)
    .where(eq(comments.threadId, thread.id))
    .orderBy(asc(comments.createdAt));

  const [avatars, summaries, images] = await Promise.all([
    resolveAvatars(viewer, [thread.authorId, ...rows.map((c) => c.authorId)]),
    reactionSummaries([thread.id], viewer.sub),
    threadImageUrls(thread.id),
  ]);
  const targets = summaries.get(thread.id);

  const { installationId: _installationId, ...rest } = thread;
  const data: ThreadDetailJson = {
    ...rest,
    pinnedAt: iso(thread.pinnedAt),
    lockedAt: iso(thread.lockedAt),
    editedAt: iso(thread.editedAt),
    createdAt: thread.createdAt.toISOString(),
    lastActivityAt: thread.lastActivityAt.toISOString(),
    authorAvatar: avatars.get(thread.authorId) ?? null,
    reactions: targets?.get("") ?? [],
    images: images.thread,
    comments: rows.map(({ installationId: _id, ...comment }) => ({
      ...comment,
      editedAt: iso(comment.editedAt),
      createdAt: comment.createdAt.toISOString(),
      authorAvatar: avatars.get(comment.authorId) ?? null,
      reactions: targets?.get(comment.id) ?? [],
      images: images.byComment.get(comment.id) ?? [],
    })),
  };
  return Response.json({ data });
}

/** Edit your own thread: needs `threads.create` and authorship. */
async function PATCH(request: Request, threadId: string) {
  const auth = await requireViewer(request, { permission: "threads.create" });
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
  if (thread.authorId !== viewer.sub) {
    return jsonError(403, "You can only edit your own threads.");
  }

  const body = await parseBody(request, editThreadSchema);
  if (!body.ok) return body.response;
  const parsed = parseRichContent(body.data.content);
  if (!parsed.ok) return jsonError(400, parsed.error);
  if (parsed.imageIds.length > MAX_THREAD_IMAGES) {
    return jsonError(
      400,
      `A thread can have up to ${MAX_THREAD_IMAGES} images.`
    );
  }
  const imageTarget = { threadId: thread.id, commentId: null };
  if (
    !(await canAttachUploads(
      viewer,
      channel.channelId,
      parsed.imageIds,
      imageTarget
    ))
  ) {
    return jsonError(400, "An image in the post is missing. Upload it again.");
  }

  const mentions = await resolveMentions(
    parsed.mentionIds,
    memberLookup(viewer)
  );
  const content = applyMentionNames(
    parsed.content,
    new Map(mentions.map((mention) => [mention.id, mention.name]))
  );

  await getDb()
    .update(threads)
    .set({
      title: body.data.title,
      content,
      contentText: parsed.text,
      mentions,
      editedAt: new Date(),
    })
    .where(eq(threads.id, thread.id));
  await attachUploads(parsed.imageIds, imageTarget);
  await releaseUnusedUploads(imageTarget, parsed.imageIds);

  await sendNotifications(
    planMentionNotifications({
      thread: { id: thread.id, title: body.data.title },
      postId: thread.id,
      actor: { id: viewer.sub, name: viewer.name },
      mentionedIds: addedMentions(thread.mentions, mentions).map((m) => m.id),
    }),
    (input) => planewardForViewer(viewer).community.notifications.send(input)
  );

  return new Response(null, { status: 204 });
}

/**
 * Delete a thread with its comments and reactions: your own (with
 * `threads.create`), or any in the channel with `threads.moderate`.
 */
async function DELETE(request: Request, threadId: string) {
  const auth = await requireViewer(request);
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

  const isAuthor =
    thread.authorId === viewer.sub && hasPermission(viewer, "threads.create");
  if (!isAuthor && !hasPermission(viewer, "threads.moderate")) {
    return jsonError(403, "You can't delete this thread.");
  }

  await deleteUploadsFor({ threadId: thread.id });
  await getDb()
    .delete(threads)
    .where(
      and(
        eq(threads.id, thread.id),
        eq(threads.installationId, viewer.installationId)
      )
    );
  return new Response(null, { status: 204 });
}

export const Route = createFileRoute("/api/threads/$threadId/")({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.threadId),
      PATCH: ({ request, params }) => PATCH(request, params.threadId),
      DELETE: ({ request, params }) => DELETE(request, params.threadId),
    },
  },
});
