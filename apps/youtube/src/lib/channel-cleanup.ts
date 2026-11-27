import { and, eq } from "drizzle-orm";

import { appChannels, getDb, series } from "@/db";

/**
 * Upsert a channel from the signed `app.channel_added` webhook, keeping its
 * current name.
 */
export async function rememberChannel(
  installationId: string,
  channelId: string,
  name: string
): Promise<void> {
  await getDb()
    .insert(appChannels)
    .values({ installationId, channelId, name })
    .onConflictDoUpdate({
      target: [appChannels.installationId, appChannels.channelId],
      set: { name },
    });
}

/**
 * Delete everything a channel had: its series, which cascades to sections,
 * videos, progress, completions and viewer snapshots, and its
 * `app_channels` row. Runs from the signed `app.channel_removed` webhook,
 * also sent for each channel when the app is uninstalled. Safe to run again.
 */
export async function purgeChannel(
  installationId: string,
  channelId: string
): Promise<{ series: number }> {
  return getDb().transaction(async (tx) => {
    const removed = await tx
      .delete(series)
      .where(
        and(
          eq(series.installationId, installationId),
          eq(series.channelId, channelId)
        )
      )
      .returning({ channelId: series.channelId });
    await tx
      .delete(appChannels)
      .where(
        and(
          eq(appChannels.installationId, installationId),
          eq(appChannels.channelId, channelId)
        )
      );
    return { series: removed.length };
  });
}
