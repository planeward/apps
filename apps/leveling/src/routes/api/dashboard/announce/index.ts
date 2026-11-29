import { createFileRoute } from "@tanstack/react-router";

import { getDb } from "@/db";
import { announceJson, textChannels } from "@/lib/announce-server";
import { jsonError, parseBody } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/levels-server";
import { announceSettingsSchema } from "@/lib/levels/announce";
import { requireViewer } from "@/lib/planeward";

const noStore = { "Cache-Control": "no-store" };

/** Staff only: level-up message settings, text channels and the last error. */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const [settings, listed] = await Promise.all([
    getSettings(getDb(), viewer.installationId),
    textChannels(viewer),
  ]);
  return Response.json(announceJson(settings, listed), { headers: noStore });
}

/**
 * Save the level-up message settings (`levels.manage`). The installation
 * comes from the claims. The target `channelId` comes from the body, a
 * deliberate exception to "ids from claims only" (like polls' announce):
 * staff pick where messages go, it must be one of this installation's text
 * channels when the list can be read, and Planeward enforces which channels
 * the app may post to.
 */
async function PUT(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "levels.manage",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const body = await parseBody(request, announceSettingsSchema);
  if (!body.ok) return body.response;

  const listed = await textChannels(viewer);
  const { channelId } = body.data;
  if (
    channelId &&
    !listed.error &&
    !listed.channels.some((channel) => channel.id === channelId)
  ) {
    return jsonError(400, "Pick a text channel @everyone can view.");
  }

  const settings = await saveSettings(viewer.installationId, {
    announce: body.data,
  });
  return Response.json(announceJson(settings, listed), { headers: noStore });
}

export const Route = createFileRoute("/api/dashboard/announce/")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      PUT: ({ request }) => PUT(request),
    },
  },
});
