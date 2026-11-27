import { createFileRoute } from "@tanstack/react-router";
import { asc, desc, eq } from "drizzle-orm";

import {
  appChannels,
  embedConfigs,
  getDb,
  installations,
  webhookDeliveries,
} from "@/db";
import { poolHealth } from "@/lib/codes";
import { countsByChannel } from "@/lib/codes-store";
import { requireViewer } from "@/lib/planeward";
import type { ChannelSummaryJson } from "@/lib/types";

const NO_CODES = { available: 0, claimed: 0, revoked: 0, lapsed: 0 };

/**
 * Staff only: the app's channels with a config summary and pool counts,
 * plus this installation's record and its recent webhook deliveries.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;
  const db = getDb();

  const [[installation], deliveries, channels, configs, counts] =
    await Promise.all([
      db
        .select()
        .from(installations)
        .where(eq(installations.id, installationId))
        .limit(1),
      db
        .select()
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.installationId, installationId))
        .orderBy(desc(webhookDeliveries.receivedAt))
        .limit(20),
      db
        .select()
        .from(appChannels)
        .where(eq(appChannels.installationId, installationId))
        .orderBy(asc(appChannels.name), asc(appChannels.addedAt)),
      db
        .select()
        .from(embedConfigs)
        .where(eq(embedConfigs.installationId, installationId)),
      countsByChannel(installationId),
    ]);

  const configByChannel = new Map(configs.map((row) => [row.channelId, row]));
  const summaries: ChannelSummaryJson[] = channels.map((channel) => {
    const config = configByChannel.get(channel.channelId);
    const channelCounts = counts.get(channel.channelId) ?? NO_CODES;
    return {
      channelId: channel.channelId,
      name: channel.name,
      config: config
        ? {
            title: config.title,
            url: config.url,
            mode: config.mode,
            codesEnabled: config.codesEnabled,
            verdict: config.framability?.verdict ?? null,
          }
        : null,
      counts: channelCounts,
      pool: config?.codesEnabled
        ? poolHealth(channelCounts, config.lowPoolThreshold)
        : null,
    };
  });

  return Response.json({
    data: {
      installation: installation ?? null,
      deliveries,
      channels: summaries,
    },
  });
}

export const Route = createFileRoute("/api/dashboard/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
