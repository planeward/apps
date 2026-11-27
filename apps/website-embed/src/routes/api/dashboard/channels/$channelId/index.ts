import { createFileRoute } from "@tanstack/react-router";

import { requireAppChannel } from "@/lib/channels";
import { embedConfigSchema } from "@/lib/embed-config";
import {
  loadConfig,
  parseBody,
  saveConfig,
  toConfigJson,
} from "@/lib/embed-server";
import { requireViewer } from "@/lib/planeward";

/*
 * Dashboard tokens carry no channel, so `$channelId` comes from the URL. This
 * is the deliberate exception to "scope by claims only", like the template's
 * `/api/announce`: the installation still comes from the claims, and the
 * channel counts only if `(installationId, channelId)` is in `app_channels`
 * (filled by signed webhooks and verified experience tokens).
 */

/** Staff with `embeds.manage`: a channel's site config. */
async function GET(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "embeds.manage",
  });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;
  const channel = await requireAppChannel(installationId, channelId);
  if (!channel.ok) return channel.response;

  const config = await loadConfig(installationId, channelId);
  return Response.json({
    data: {
      channelId,
      name: channel.channel.name,
      config: config ? toConfigJson(config) : null,
    },
  });
}

/** Staff with `embeds.manage`: set a channel's site config. */
async function PUT(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "embeds.manage",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = await requireAppChannel(viewer.installationId, channelId);
  if (!channel.ok) return channel.response;
  const body = await parseBody(request, embedConfigSchema);
  if (!body.ok) return body.response;

  const saved = await saveConfig(
    request,
    {
      installationId: viewer.installationId,
      channelId,
      updatedBy: viewer.sub,
    },
    body.data
  );
  if (!saved.ok) return saved.response;
  return Response.json({ data: toConfigJson(saved.config) });
}

export const Route = createFileRoute("/api/dashboard/channels/$channelId/")({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.channelId),
      PUT: ({ request, params }) => PUT(request, params.channelId),
    },
  },
});
