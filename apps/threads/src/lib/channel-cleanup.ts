import { and, eq } from "drizzle-orm";

import { channelSettings, getDb, threads, uploads } from "@/db";
import { deleteObjects } from "@/storage/s3";

/**
 * Delete everything a channel had: its images in storage (posted or not),
 * then its threads, which cascade to comments, reactions and upload rows,
 * and its heading. Runs from the signed `app.channel_removed` webhook, also
 * sent for each channel when the app is uninstalled. Safe to run again: a
 * storage failure throws before any row is deleted, so Planeward's retry
 * finishes the job.
 */
export async function purgeChannel(
  installationId: string,
  channelId: string
): Promise<{ threads: number; images: number }> {
  const db = getDb();
  const inChannel = (table: typeof uploads | typeof threads) =>
    and(
      eq(table.installationId, installationId),
      eq(table.channelId, channelId)
    );

  const images = await db
    .select({ objectKey: uploads.objectKey })
    .from(uploads)
    .where(inChannel(uploads));
  await deleteObjects(images.map((image) => image.objectKey));

  const deleted = await db.transaction(async (tx) => {
    await tx.delete(uploads).where(inChannel(uploads));
    const removed = await tx
      .delete(threads)
      .where(inChannel(threads))
      .returning({ id: threads.id });
    await tx
      .delete(channelSettings)
      .where(
        and(
          eq(channelSettings.installationId, installationId),
          eq(channelSettings.channelId, channelId)
        )
      );
    return removed.length;
  });

  return { threads: deleted, images: images.length };
}
