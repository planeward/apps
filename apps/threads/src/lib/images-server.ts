import { and, eq, inArray, isNull, notInArray, or } from "drizzle-orm";

import type { Viewer } from "@repo/planeward/server";

import { getDb, uploads, type Upload } from "@/db";
import { deleteObjects, presignGet } from "@/storage/s3";

/** What an upload is attached to. A thread's own images have no comment. */
export type UploadTarget = { threadId: string; commentId: string | null };

function targetFilter(target: UploadTarget) {
  return and(
    eq(uploads.threadId, target.threadId),
    target.commentId
      ? eq(uploads.commentId, target.commentId)
      : isNull(uploads.commentId)
  );
}

/**
 * True when every id can go on `target`: in the viewer's installation and
 * channel, and either unattached and uploaded by the viewer, or already on
 * this target. `target` is null for a post that doesn't exist yet.
 */
export async function canAttachUploads(
  viewer: Viewer,
  channelId: string,
  ids: readonly string[],
  target: UploadTarget | null
): Promise<boolean> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return true;
  const unattached = and(
    isNull(uploads.threadId),
    eq(uploads.uploaderId, viewer.sub)
  );
  const rows = await getDb()
    .select({ id: uploads.id })
    .from(uploads)
    .where(
      and(
        inArray(uploads.id, unique),
        eq(uploads.installationId, viewer.installationId),
        eq(uploads.channelId, channelId),
        target ? or(unattached, targetFilter(target)) : unattached
      )
    );
  return rows.length === unique.length;
}

/** Attach ids already checked with `canAttachUploads`. */
export async function attachUploads(
  ids: readonly string[],
  target: UploadTarget
): Promise<void> {
  if (ids.length === 0) return;
  await getDb()
    .update(uploads)
    .set({ threadId: target.threadId, commentId: target.commentId })
    .where(inArray(uploads.id, [...new Set(ids)]));
}

async function deleteRows(rows: Pick<Upload, "id" | "objectKey">[]) {
  if (rows.length === 0) return;
  try {
    await deleteObjects(rows.map((row) => row.objectKey));
  } catch (error) {
    // A member's delete shouldn't fail on a storage hiccup; the objects are
    // orphaned instead.
    console.error("[threads] image cleanup failed", error);
  }
  await getDb()
    .delete(uploads)
    .where(
      inArray(
        uploads.id,
        rows.map((row) => row.id)
      )
    );
}

/** After an edit: delete the target's images that are no longer used. */
export async function releaseUnusedUploads(
  target: UploadTarget,
  keepIds: readonly string[]
): Promise<void> {
  const rows = await getDb()
    .select({ id: uploads.id, objectKey: uploads.objectKey })
    .from(uploads)
    .where(
      and(
        targetFilter(target),
        keepIds.length > 0 ? notInArray(uploads.id, [...keepIds]) : undefined
      )
    );
  await deleteRows(rows);
}

/**
 * Before deleting a thread (all of its images, comments' included) or one
 * comment: delete the stored objects. The rows then cascade with the post.
 */
export async function deleteUploadsFor(
  scope: { threadId: string } | { commentId: string }
): Promise<void> {
  const rows = await getDb()
    .select({ id: uploads.id, objectKey: uploads.objectKey })
    .from(uploads)
    .where(
      "commentId" in scope
        ? eq(uploads.commentId, scope.commentId)
        : eq(uploads.threadId, scope.threadId)
    );
  await deleteRows(rows);
}

/** Presigned links for a thread's images, keyed by upload id. */
export async function threadImageUrls(threadId: string): Promise<{
  thread: Record<string, string>;
  byComment: Map<string, { id: string; url: string }[]>;
}> {
  const rows = await getDb()
    .select()
    .from(uploads)
    .where(eq(uploads.threadId, threadId))
    .orderBy(uploads.createdAt);
  const signed = await Promise.all(
    rows.map(async (row) => ({ row, url: await presignGet(row.objectKey) }))
  );
  const thread: Record<string, string> = {};
  const byComment = new Map<string, { id: string; url: string }[]>();
  for (const { row, url } of signed) {
    if (!url) continue;
    if (row.commentId) {
      const list = byComment.get(row.commentId) ?? [];
      list.push({ id: row.id, url });
      byComment.set(row.commentId, list);
    } else {
      thread[row.id] = url;
    }
  }
  return { thread, byComment };
}
