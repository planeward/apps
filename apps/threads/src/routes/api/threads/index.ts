import { createFileRoute } from "@tanstack/react-router";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { applyMentionNames, parseRichContent } from "@repo/rich-text/content";

import { getDb, reactions, threads } from "@/db";
import { jsonError } from "@/lib/api";
import { MAX_THREAD_IMAGES } from "@/lib/images";
import { attachUploads, canAttachUploads } from "@/lib/images-server";
import { resolveMentions } from "@/lib/mentions";
import { planMentionNotifications, sendNotifications } from "@/lib/notify";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import {
  memberLookup,
  parseBody,
  reactionSummaries,
  rememberAuthor,
  requireChannel,
  resolveAvatars,
  threadTitleSchema,
} from "@/lib/threads-server";
import type { ThreadListResponse } from "@/lib/types";

const PAGE_SIZE = 30;
const PREVIEW_LENGTH = 280;

const listQuerySchema = z.object({
  sort: z.enum(["latest", "top"]).catch("latest"),
  offset: z.coerce.number().int().min(0).max(10_000).catch(0),
});

const createThreadSchema = z.object({
  title: threadTitleSchema,
  content: z.unknown(),
});

/** Threads in the viewer's channel: pinned first, then latest activity or most reactions. */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;

  const url = new URL(request.url);
  const { sort, offset } = listQuerySchema.parse({
    sort: url.searchParams.get("sort") ?? undefined,
    offset: url.searchParams.get("offset") ?? undefined,
  });

  const reactionCount = sql<number>`(
    select count(*)::int from ${reactions}
    where ${reactions.threadId} = ${threads.id} and ${reactions.commentId} is null
  )`;

  const rows = await getDb()
    .select({
      id: threads.id,
      channelId: threads.channelId,
      authorId: threads.authorId,
      authorName: threads.authorName,
      title: threads.title,
      contentText: sql<string>`left(${threads.contentText}, ${PREVIEW_LENGTH})`,
      pinnedAt: threads.pinnedAt,
      lockedAt: threads.lockedAt,
      editedAt: threads.editedAt,
      createdAt: threads.createdAt,
      lastActivityAt: threads.lastActivityAt,
      commentCount: threads.commentCount,
    })
    .from(threads)
    .where(
      and(
        eq(threads.installationId, viewer.installationId),
        eq(threads.channelId, channel.channelId)
      )
    )
    .orderBy(
      sql`${threads.pinnedAt} is null`,
      desc(threads.pinnedAt),
      ...(sort === "top" ? [desc(reactionCount)] : []),
      desc(threads.lastActivityAt)
    )
    .limit(PAGE_SIZE + 1)
    .offset(offset);

  const page = rows.slice(0, PAGE_SIZE);
  const [avatars, summaries] = await Promise.all([
    resolveAvatars(
      viewer,
      page.map((row) => row.authorId)
    ),
    reactionSummaries(
      page.map((row) => row.id),
      viewer.sub,
      { threadOnly: true }
    ),
  ]);

  const body: ThreadListResponse = {
    data: page.map((row) => ({
      ...row,
      pinnedAt: row.pinnedAt?.toISOString() ?? null,
      lockedAt: row.lockedAt?.toISOString() ?? null,
      editedAt: row.editedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      lastActivityAt: row.lastActivityAt.toISOString(),
      authorAvatar: avatars.get(row.authorId) ?? null,
      reactions: summaries.get(row.id)?.get("") ?? [],
    })),
    nextOffset: rows.length > PAGE_SIZE ? offset + PAGE_SIZE : null,
  };
  return Response.json(body);
}

/** Needs the community permission `threads.create`. */
async function POST(request: Request) {
  const auth = await requireViewer(request, { permission: "threads.create" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;

  const body = await parseBody(request, createThreadSchema);
  if (!body.ok) return body.response;
  const parsed = parseRichContent(body.data.content);
  if (!parsed.ok) return jsonError(400, parsed.error);
  if (parsed.imageIds.length > MAX_THREAD_IMAGES) {
    return jsonError(
      400,
      `A thread can have up to ${MAX_THREAD_IMAGES} images.`
    );
  }
  if (
    !(await canAttachUploads(viewer, channel.channelId, parsed.imageIds, null))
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

  // Installation, channel and author come from the verified token, never the body.
  const [thread] = await getDb()
    .insert(threads)
    .values({
      installationId: viewer.installationId,
      channelId: channel.channelId,
      authorId: viewer.sub,
      authorName: viewer.name,
      title: body.data.title,
      content,
      contentText: parsed.text,
      mentions,
    })
    .returning({ id: threads.id, title: threads.title });
  await attachUploads(parsed.imageIds, {
    threadId: thread!.id,
    commentId: null,
  });

  await Promise.all([
    rememberAuthor(viewer),
    sendNotifications(
      planMentionNotifications({
        thread: thread!,
        postId: thread!.id,
        actor: { id: viewer.sub, name: viewer.name },
        mentionedIds: mentions.map((mention) => mention.id),
      }),
      (input) => planewardForViewer(viewer).community.notifications.send(input)
    ),
  ]);

  return Response.json({ data: { id: thread!.id } }, { status: 201 });
}

export const Route = createFileRoute("/api/threads/")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      POST: ({ request }) => POST(request),
    },
  },
});
