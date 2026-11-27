import { createFileRoute } from "@tanstack/react-router";

import { rememberViewerChannel } from "@/lib/channels";
import { codeViewState, poolHealth } from "@/lib/codes";
import { heldCode, membershipOf, poolCounts } from "@/lib/codes-store";
import { embedConfigSchema } from "@/lib/embed-config";
import {
  hasPermission,
  loadConfig,
  parseBody,
  requireChannel,
  saveConfig,
  toConfigJson,
} from "@/lib/embed-server";
import { requireViewer } from "@/lib/planeward";
import type { EmbedViewJson } from "@/lib/types";

/**
 * The viewer's channel: its site, the viewer's access-code state, and the
 * pool's health for admins. Installation, channel and holder all come from
 * the verified token.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const scope = {
    installationId: viewer.installationId,
    channelId: channel.channelId,
  };

  const isAdmin = viewer.role === "admin";
  const [config, held, membership, counts] = await Promise.all([
    loadConfig(scope.installationId, scope.channelId),
    heldCode(scope, viewer.sub),
    membershipOf(scope.installationId, viewer.sub),
    poolCounts(scope),
    rememberViewerChannel(scope.installationId, scope.channelId),
  ]);

  const state = codeViewState({
    codesEnabled: Boolean(config?.codesEnabled),
    held: held && held.status !== "available" ? { status: held.status } : null,
    membership: membership?.status ?? null,
    canClaim: hasPermission(viewer, "codes.claim"),
    available: counts.available,
  });

  const body: EmbedViewJson = {
    config: config ? toConfigJson(config) : null,
    code: { state, value: state === "show" ? (held?.code ?? null) : null },
    pool:
      isAdmin && config ? poolHealth(counts, config.lowPoolThreshold) : null,
    canConfigure: isAdmin && hasPermission(viewer, "embed.configure"),
  };
  return Response.json(
    { data: body },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** Set the viewer's channel site in place: admins with `embed.configure`. */
async function PUT(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "embed.configure",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const body = await parseBody(request, embedConfigSchema);
  if (!body.ok) return body.response;

  await rememberViewerChannel(viewer.installationId, channel.channelId);
  const saved = await saveConfig(
    request,
    {
      installationId: viewer.installationId,
      channelId: channel.channelId,
      updatedBy: viewer.sub,
    },
    body.data
  );
  if (!saved.ok) return saved.response;
  return Response.json({ data: toConfigJson(saved.config) });
}

export const Route = createFileRoute("/api/embed/")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      PUT: ({ request }) => PUT(request),
    },
  },
});
