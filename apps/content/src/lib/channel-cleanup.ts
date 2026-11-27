import { and, eq } from "drizzle-orm";

import { channels, getDb, pages, revisions, uploads } from "@/db";
import { deleteObjects } from "@/storage/s3";

/**
 * Delete everything a channel had: its images in storage first, then its
 * page, revisions, upload rows and channel row. Runs from the signed
 * `app.channel_removed` webhook, also sent for each channel when the app is
 * uninstalled. Safe to run again: a storage failure throws before any row is
 * deleted, so Planeward's retry finishes the job.
 */
export async function purgeChannel(
  installationId: string,
  channelId: string
): Promise<{ revisions: number; images: number }> {
  const db = getDb();
  const inChannel = (
    table: typeof uploads | typeof pages | typeof revisions | typeof channels
  ) =>
    and(
      eq(table.installationId, installationId),
      eq(table.channelId, channelId)
    );

  const images = await db
    .select({ objectKey: uploads.objectKey })
    .from(uploads)
    .where(inChannel(uploads));
  await deleteObjects(images.map((image) => image.objectKey));

  const removed = await db.transaction(async (tx) => {
    await tx.delete(uploads).where(inChannel(uploads));
    // The page points at a revision, so it goes first.
    await tx.delete(pages).where(inChannel(pages));
    const deleted = await tx
      .delete(revisions)
      .where(inChannel(revisions))
      .returning({ id: revisions.id });
    await tx.delete(channels).where(inChannel(channels));
    return deleted.length;
  });

  return { revisions: removed, images: images.length };
}
