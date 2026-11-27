import { and, eq } from "drizzle-orm";

import {
  PlanewardApiError,
  type CommunityChannel,
} from "@planeward/sdk/server";
import type { Viewer } from "@repo/planeward/server";

import { appChannels, getDb, polls } from "@/db";

import { planewardForViewer } from "./planeward";

/**
 * The community's channels `@everyone` can view (COMMUNITY_MESSAGES_WRITE
 * allows this list). Empty, with the reason, when Planeward refuses.
 */
export async function communityChannels(
  viewer: Viewer
): Promise<{ channels: CommunityChannel[]; error: string | null }> {
  try {
    const { data } = await planewardForViewer(viewer).community.channels.list();
    return { channels: data, error: null };
  } catch (error) {
    if (error instanceof PlanewardApiError) {
      console.warn("[polls] channel list failed", error.status, error.message);
      return { channels: [], error: error.message };
    }
    throw error;
  }
}

/** True if `channelId` is one of this installation's app channels. */
export async function isAppChannel(
  installationId: string,
  channelId: string
): Promise<boolean> {
  const [row] = await getDb()
    .select({ channelId: appChannels.channelId })
    .from(appChannels)
    .where(
      and(
        eq(appChannels.installationId, installationId),
        eq(appChannels.channelId, channelId)
      )
    )
    .limit(1);
  return Boolean(row);
}

/**
 * Delete everything a channel had: its polls, which cascade to options,
 * ballots and votes, and its `app_channels` row. Runs from the signed
 * `app.channel_removed` webhook, also sent for each channel when the app is
 * uninstalled. Safe to run again.
 */
export async function purgeChannel(
  installationId: string,
  channelId: string
): Promise<{ polls: number }> {
  return getDb().transaction(async (tx) => {
    const removed = await tx
      .delete(polls)
      .where(
        and(
          eq(polls.installationId, installationId),
          eq(polls.channelId, channelId)
        )
      )
      .returning({ id: polls.id });
    await tx
      .delete(appChannels)
      .where(
        and(
          eq(appChannels.installationId, installationId),
          eq(appChannels.channelId, channelId)
        )
      );
    return { polls: removed.length };
  });
}
