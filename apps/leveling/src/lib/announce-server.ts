import { PlanewardApiError } from "@planeward/sdk/server";
import type { Viewer } from "@repo/planeward/server";

import type { Settings } from "./levels-server";
import { planewardForViewer } from "./planeward";
import type { AnnounceChannelJson, DashboardAnnounceJson } from "./types";

/**
 * The text channels `@everyone` can view (`COMMUNITY_MESSAGES_READ` allows
 * this list), where level-up messages can go. Empty, with the reason, when
 * Planeward refuses.
 */
export async function textChannels(viewer: Viewer): Promise<{
  channels: AnnounceChannelJson[];
  error: string | null;
}> {
  try {
    const { data } = await planewardForViewer(viewer).community.channels.list();
    return {
      channels: data
        .filter((channel) => channel.kind === "TEXT")
        .map((channel) => ({ id: channel.id, name: channel.name })),
      error: null,
    };
  } catch (error) {
    if (error instanceof PlanewardApiError) {
      console.warn(
        "[leveling] channel list failed",
        error.status,
        error.message
      );
      return { channels: [], error: error.message };
    }
    throw error;
  }
}

export function announceJson(
  settings: Settings,
  listed: Awaited<ReturnType<typeof textChannels>>
): DashboardAnnounceJson {
  return {
    settings: settings.announce,
    channels: listed.channels,
    listError: listed.error,
    lastError: settings.announceError
      ? {
          code: settings.announceError.code,
          at: settings.announceError.at.toISOString(),
        }
      : null,
  };
}
