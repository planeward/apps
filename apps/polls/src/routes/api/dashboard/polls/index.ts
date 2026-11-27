import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { can } from "@planeward/sdk/server";

import { appChannels, getDb, polls } from "@/db";
import { jsonError } from "@/lib/api";
import { isAppChannel } from "@/lib/channels-server";
import { requireViewer } from "@/lib/planeward";
import { parsePollInput } from "@/lib/poll-input";
import {
  createPoll,
  dashboardViewer,
  inScope,
  offsetSchema,
  PAGE_SIZE,
  pollOrder,
  pollViews,
} from "@/lib/polls-server";
import type { DashboardPollJson } from "@/lib/types";

const channelIdSchema = z.string().trim().min(1).max(64);

/**
 * Staff only: polls across the installation's app channels, pinned first,
 * then newest. The installation comes from the claims. `channelId` only
 * narrows rows already scoped to it (a dashboard token has no channel).
 */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const url = new URL(request.url);
  const channelId = channelIdSchema
    .optional()
    .catch(undefined)
    .parse(url.searchParams.get("channelId") ?? undefined);
  const offset = offsetSchema.parse(
    url.searchParams.get("offset") ?? undefined
  );

  const [rows, channels] = await Promise.all([
    getDb()
      .select()
      .from(polls)
      .where(inScope({ installationId: viewer.installationId, channelId }))
      .orderBy(...pollOrder)
      .limit(PAGE_SIZE + 1)
      .offset(offset),
    getDb()
      .select({ id: appChannels.channelId, name: appChannels.name })
      .from(appChannels)
      .where(eq(appChannels.installationId, viewer.installationId)),
  ]);

  const names = new Map(channels.map((channel) => [channel.id, channel.name]));
  const views = await pollViews(rows.slice(0, PAGE_SIZE), null, () =>
    dashboardViewer(can(viewer, "dashboard.manage"))
  );
  const data: DashboardPollJson[] = views.map((poll) => ({
    ...poll,
    channelName: names.get(poll.channelId) ?? null,
  }));
  return Response.json({
    data,
    nextOffset: rows.length > PAGE_SIZE ? offset + PAGE_SIZE : null,
  });
}

/**
 * Staff with `dashboard.manage`: start a poll in one of the app's channels.
 * `channelId` comes from the body: the deliberate exception to "scope by
 * claims only", as in the template's `/api/announce`. A dashboard token has
 * no channel, so staff pick one, and it's accepted only if it's in
 * `app_channels` for the claims' installation (filled by signed
 * `app.channel_added` webhooks and verified experience tokens).
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "dashboard.manage",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const raw: unknown = await request.json().catch(() => null);
  const channelId = channelIdSchema.safeParse(
    raw && typeof raw === "object" && "channelId" in raw
      ? raw.channelId
      : undefined
  );
  if (!channelId.success) return jsonError(400, "Pick a channel.");
  if (!(await isAppChannel(viewer.installationId, channelId.data))) {
    return jsonError(400, "That isn't one of the app's channels.");
  }
  const input = parsePollInput(raw, new Date());
  if (!input.ok) return jsonError(400, input.error);

  const poll = await createPoll(
    { installationId: viewer.installationId, channelId: channelId.data },
    { id: viewer.sub, name: viewer.name, role: "admin" },
    input.data
  );
  const [view] = await pollViews([poll], null, () =>
    dashboardViewer(can(viewer, "dashboard.manage"))
  );
  const [channel] = await getDb()
    .select({ name: appChannels.name })
    .from(appChannels)
    .where(
      and(
        eq(appChannels.installationId, viewer.installationId),
        eq(appChannels.channelId, poll.channelId)
      )
    )
    .limit(1);
  return Response.json(
    { data: { ...view, channelName: channel?.name ?? null } },
    { status: 201 }
  );
}

export const Route = createFileRoute("/api/dashboard/polls/")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      POST: ({ request }) => POST(request),
    },
  },
});
