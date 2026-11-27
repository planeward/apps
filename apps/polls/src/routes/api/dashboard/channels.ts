import { createFileRoute } from "@tanstack/react-router";
import { and, asc, eq, sql } from "drizzle-orm";

import { appChannels, getDb, polls } from "@/db";
import { communityChannels } from "@/lib/channels-server";
import { requireViewer } from "@/lib/planeward";
import type { AppChannelJson, DashboardChannelsResponse } from "@/lib/types";

/**
 * Staff only: the app's channels with poll counts (where polls can be
 * created), and the community's text channels (where polls can be announced).
 */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const [rows, listed] = await Promise.all([
    getDb()
      .select({
        id: appChannels.channelId,
        name: appChannels.name,
        addedAt: appChannels.addedAt,
        polls: sql<number>`count(${polls.id})::int`,
        openPolls: sql<number>`(count(${polls.id}) filter (where ${polls.closedAt} is null and (${polls.closesAt} is null or ${polls.closesAt} > now())))::int`,
      })
      .from(appChannels)
      .leftJoin(
        polls,
        and(
          eq(polls.installationId, appChannels.installationId),
          eq(polls.channelId, appChannels.channelId)
        )
      )
      .where(eq(appChannels.installationId, viewer.installationId))
      .groupBy(appChannels.channelId, appChannels.name, appChannels.addedAt)
      .orderBy(asc(appChannels.addedAt)),
    communityChannels(viewer),
  ]);

  // Rows backfilled from tokens have no name; the channel list fills it in.
  const names = new Map(listed.channels.map((c) => [c.id, c.name]));
  const data: AppChannelJson[] = rows.map((row) => ({
    id: row.id,
    name: names.get(row.id) ?? row.name,
    polls: row.polls,
    openPolls: row.openPolls,
  }));

  const body: DashboardChannelsResponse = {
    data: {
      appChannels: data,
      targets: listed.channels
        .filter((channel) => channel.kind === "TEXT")
        .map((channel) => ({ id: channel.id, name: channel.name })),
      listError: listed.error,
    },
  };
  return Response.json(body);
}

export const Route = createFileRoute("/api/dashboard/channels")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
