import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { PlanewardApiError } from "@planeward/sdk/server";
import type { Viewer } from "@repo/planeward/server";

import {
  comments,
  getDb,
  reactions,
  staffAvatars,
  threads,
  type StoredMention,
} from "@/db";

import { jsonError } from "./api";
import { MAX_COMMENT_IMAGES } from "./images";
import type { AppPermission } from "./permissions";
import { planewardForViewer } from "./planeward";
import { REACTION_EMOJI, type ReactionEmoji } from "./reactions";
import type { ReactionSummary } from "./types";

export const uuidSchema = z.uuid();

export const threadTitleSchema = z
  .string()
  .trim()
  .min(1, "Give the thread a title.")
  .max(150, "Keep the title under 150 characters.");

/** A comment: markdown text, images, or both. */
export const commentInputSchema = z
  .object({
    body: z
      .string()
      .trim()
      .max(5000, "Keep comments under 5,000 characters.")
      .default(""),
    imageIds: z
      .array(z.uuid())
      .max(MAX_COMMENT_IMAGES, `Add up to ${MAX_COMMENT_IMAGES} images.`)
      .default([]),
  })
  .refine(
    (value) => value.body.length > 0 || value.imageIds.length > 0,
    "Write something first."
  );

export function hasPermission(viewer: Viewer, key: AppPermission): boolean {
  return viewer.permissions.includes(key);
}

/** Experience routes only work inside a channel. */
export function requireChannel(
  viewer: Viewer
): { ok: true; channelId: string } | { ok: false; response: Response } {
  if (!viewer.channelId) {
    return {
      ok: false,
      response: jsonError(400, "Threads are only available in a channel."),
    };
  }
  return { ok: true, channelId: viewer.channelId };
}

/** Parse a JSON body with `schema`, or a 400 with the first issue. */
export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonError(
        400,
        parsed.error.issues[0]?.message ?? "Invalid request."
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

/**
 * Look up a mentioned member in the viewer's community. Only active members
 * count, with the name Planeward reports (never the client's).
 */
export function memberLookup(viewer: Viewer) {
  const planeward = planewardForViewer(viewer);
  return async (id: string): Promise<StoredMention | null> => {
    try {
      const { data } = await planeward.community.members.get(id);
      return data.status === "ACTIVE"
        ? { id: data.id, name: data.displayName }
        : null;
    } catch (error) {
      if (error instanceof PlanewardApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  };
}

const MAX_AVATAR_LOOKUPS = 40;

function isNotFound(reason: unknown): boolean {
  return reason instanceof PlanewardApiError && reason.status === 404;
}

/** Keep a staff viewer's avatar from their token for the next readers. */
async function rememberStaffAvatar(viewer: Viewer): Promise<void> {
  const values = { avatarUrl: viewer.avatar, updatedAt: new Date() };
  await getDb()
    .insert(staffAvatars)
    .values({
      installationId: viewer.installationId,
      staffId: viewer.sub,
      ...values,
    })
    .onConflictDoUpdate({
      target: [staffAvatars.installationId, staffAvatars.staffId],
      set: values,
    });
}

/**
 * Current avatar URLs for authors. Community members' avatars come from the
 * members API on every read: Planeward signs them and they expire, so they
 * are never stored. Staff authors aren't community members (their id is a
 * workspace membership), so theirs come from `staff_avatars`, refreshed
 * whenever a staff viewer's own lookup misses. The viewer always gets the
 * avatar from their own token. Unknown authors map to null.
 */
export async function resolveAvatars(
  viewer: Viewer,
  authorIds: readonly string[]
): Promise<Map<string, string | null>> {
  const planeward = planewardForViewer(viewer);
  const ids = [...new Set(authorIds)].slice(0, MAX_AVATAR_LOOKUPS);
  const results = await Promise.allSettled(
    ids.map((id) => planeward.community.members.get(id))
  );

  const avatars = new Map<string, string | null>();
  const notMembers: string[] = [];
  results.forEach((result, index) => {
    const id = ids[index]!;
    if (result.status === "fulfilled") {
      avatars.set(id, result.value.data.avatarUrl);
    } else {
      avatars.set(id, null);
      if (isNotFound(result.reason)) notMembers.push(id);
    }
  });

  if (notMembers.includes(viewer.sub)) await rememberStaffAvatar(viewer);
  if (notMembers.length > 0) {
    const stored = await getDb()
      .select({ id: staffAvatars.staffId, url: staffAvatars.avatarUrl })
      .from(staffAvatars)
      .where(
        and(
          eq(staffAvatars.installationId, viewer.installationId),
          inArray(staffAvatars.staffId, notMembers)
        )
      );
    for (const row of stored) avatars.set(row.id, row.url);
  }
  if (avatars.has(viewer.sub) && viewer.avatar) {
    avatars.set(viewer.sub, viewer.avatar);
  }
  return avatars;
}

/**
 * After a write: if the author is staff, keep their avatar so other readers
 * see it. One members lookup; a member author needs nothing stored.
 */
export async function rememberAuthor(viewer: Viewer): Promise<void> {
  try {
    await planewardForViewer(viewer).community.members.get(viewer.sub);
  } catch (error) {
    if (isNotFound(error)) await rememberStaffAvatar(viewer);
    else console.warn("[threads] author lookup failed", error);
  }
}

/** A thread in the viewer's installation and channel, or null. */
export async function findThread(
  installationId: string,
  channelId: string,
  threadId: string
) {
  const [thread] = await getDb()
    .select()
    .from(threads)
    .where(
      and(
        eq(threads.id, threadId),
        eq(threads.installationId, installationId),
        eq(threads.channelId, channelId)
      )
    )
    .limit(1);
  return thread ?? null;
}

/** Reaction counts per target, keyed by comment id (`""` for the thread itself). */
export async function reactionSummaries(
  threadIds: readonly string[],
  viewerId: string,
  options: { threadOnly?: boolean } = {}
): Promise<Map<string, Map<string, ReactionSummary[]>>> {
  const byThread = new Map<string, Map<string, ReactionSummary[]>>();
  if (threadIds.length === 0) return byThread;

  const rows = await getDb()
    .select({
      threadId: reactions.threadId,
      commentId: reactions.commentId,
      emoji: reactions.emoji,
      count: sql<number>`count(*)::int`,
      reactedByMe: sql<boolean>`bool_or(${reactions.memberId} = ${viewerId})`,
    })
    .from(reactions)
    .where(
      and(
        inArray(reactions.threadId, [...threadIds]),
        options.threadOnly ? isNull(reactions.commentId) : undefined
      )
    )
    .groupBy(reactions.threadId, reactions.commentId, reactions.emoji);

  for (const row of rows) {
    let targets = byThread.get(row.threadId);
    if (!targets) byThread.set(row.threadId, (targets = new Map()));
    const key = row.commentId ?? "";
    const list = targets.get(key) ?? [];
    list.push({
      emoji: row.emoji,
      count: row.count,
      reactedByMe: row.reactedByMe,
    });
    targets.set(key, list);
  }
  for (const targets of byThread.values()) {
    for (const list of targets.values()) {
      list.sort(
        (a, b) =>
          REACTION_EMOJI.indexOf(a.emoji as ReactionEmoji) -
          REACTION_EMOJI.indexOf(b.emoji as ReactionEmoji)
      );
    }
  }
  return byThread;
}

/** Distinct authors of a thread's comments, excluding `exceptCommentId`. */
export async function commenterIds(
  threadId: string,
  exceptCommentId: string
): Promise<string[]> {
  const rows = await getDb()
    .selectDistinct({ authorId: comments.authorId })
    .from(comments)
    .where(
      and(
        eq(comments.threadId, threadId),
        sql`${comments.id} <> ${exceptCommentId}`
      )
    );
  return rows.map((row) => row.authorId);
}

/** Pin and lock flags for a thread, from a moderator. */
export const moderationSchema = z
  .object({ pinned: z.boolean().optional(), locked: z.boolean().optional() })
  .refine(
    (value) => value.pinned !== undefined || value.locked !== undefined,
    "Nothing to change."
  );

export function moderationUpdate(input: z.infer<typeof moderationSchema>) {
  const now = new Date();
  return {
    ...(input.pinned === undefined
      ? {}
      : { pinnedAt: input.pinned ? now : null }),
    ...(input.locked === undefined
      ? {}
      : { lockedAt: input.locked ? now : null }),
  };
}
