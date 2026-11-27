import { and, eq } from "drizzle-orm";

import { accessCodes, appChannels, embedConfigs, getDb } from "@/db";

/**
 * Delete everything a channel had: its access codes, its site config and its
 * `app_channels` row. Runs from the signed `app.channel_removed` webhook,
 * also sent for each channel when the app is uninstalled. One transaction,
 * so a retried delivery finds either everything or nothing.
 */
export async function purgeChannel(
  installationId: string,
  channelId: string
): Promise<{ codes: number }> {
  return getDb().transaction(async (tx) => {
    const codes = await tx
      .delete(accessCodes)
      .where(
        and(
          eq(accessCodes.installationId, installationId),
          eq(accessCodes.channelId, channelId)
        )
      )
      .returning({ id: accessCodes.id });
    await tx
      .delete(embedConfigs)
      .where(
        and(
          eq(embedConfigs.installationId, installationId),
          eq(embedConfigs.channelId, channelId)
        )
      );
    await tx
      .delete(appChannels)
      .where(
        and(
          eq(appChannels.installationId, installationId),
          eq(appChannels.channelId, channelId)
        )
      );
    return { codes: codes.length };
  });
}
