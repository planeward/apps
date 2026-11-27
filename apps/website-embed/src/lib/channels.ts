import { and, eq } from "drizzle-orm";

import { appChannels, getDb, type AppChannel } from "@/db";

import { jsonError } from "./api";

/**
 * Remember a channel from a verified experience token. The webhook may not
 * have arrived (or the app predates it), and a dashboard can only target
 * channels listed in `app_channels`.
 */
export async function rememberViewerChannel(
  installationId: string,
  channelId: string
): Promise<void> {
  await getDb()
    .insert(appChannels)
    .values({ installationId, channelId, source: "viewer" })
    .onConflictDoNothing();
}

/** Upsert from the signed `app.channel_added` webhook. */
export async function upsertWebhookChannel(channel: {
  installationId: string;
  channelId: string;
  name: string;
  categoryId: string | null;
  addedAt: Date;
}): Promise<void> {
  const values = {
    name: channel.name,
    categoryId: channel.categoryId,
    source: "webhook" as const,
    updatedAt: new Date(),
  };
  await getDb()
    .insert(appChannels)
    .values({
      installationId: channel.installationId,
      channelId: channel.channelId,
      addedAt: channel.addedAt,
      ...values,
    })
    .onConflictDoUpdate({
      target: [appChannels.installationId, appChannels.channelId],
      set: values,
    });
}

/**
 * A dashboard route's target channel. Dashboard tokens carry no channel, so
 * the id comes from the URL: it counts only when `(installationId,
 * channelId)` is in `app_channels`, filled by signed webhooks and verified
 * experience tokens. The installation always comes from the claims.
 */
export async function requireAppChannel(
  installationId: string,
  channelId: string
): Promise<
  { ok: true; channel: AppChannel } | { ok: false; response: Response }
> {
  const [channel] = await getDb()
    .select()
    .from(appChannels)
    .where(
      and(
        eq(appChannels.installationId, installationId),
        eq(appChannels.channelId, channelId)
      )
    )
    .limit(1);
  if (!channel) {
    return {
      ok: false,
      response: jsonError(
        404,
        "That channel isn't one of this app's channels."
      ),
    };
  }
  return { ok: true, channel };
}
