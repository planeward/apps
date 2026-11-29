import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { PlanewardApiError } from "@planeward/sdk/server";

import { getDb } from "@/db";
import { jsonError, parseBody } from "@/lib/api";
import { getSettings, setAnnounceError } from "@/lib/levels-server";
import {
  ANNOUNCE_TEMPLATE_MAX,
  announceErrorCode,
  renderAnnouncement,
} from "@/lib/levels/announce";
import { MAX_LEVELS } from "@/lib/levels/ladder";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import type { AnnounceTestJson } from "@/lib/types";

const testSchema = z.object({
  channelId: z.string().trim().min(1, "Pick a channel.").max(128),
  template: z
    .string()
    .trim()
    .min(1, "Write a message.")
    .max(ANNOUNCE_TEMPLATE_MAX),
  level: z.number().int().min(1).max(MAX_LEVELS),
});

/**
 * "Send test message" (`levels.manage`): post the dashboard's preview to a
 * channel as the app, rendered with the viewer's own name and never as a
 * mention, and report what Planeward said. The installation comes from the
 * claims; the target `channelId` from the body is the same deliberate
 * admin-target exception as `PUT /api/dashboard/announce` (Planeward
 * enforces which channels the app may post to).
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "levels.manage",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const body = await parseBody(request, testSchema);
  if (!body.ok) return body.response;
  const { channelId, template } = body.data;

  const settings = await getSettings(getDb(), viewer.installationId);
  const level = Math.min(body.data.level, settings.ladder.length);
  const message = renderAnnouncement({
    template,
    ladder: settings.ladder,
    level,
    member: {
      id: viewer.sub,
      name: viewer.name,
      xp: settings.ladder[level - 1]?.minXp ?? 0,
    },
    mention: false,
  });
  if (!message) return jsonError(400, "The message is empty.");

  let result: AnnounceTestJson;
  try {
    await planewardForViewer(viewer).community.messages.create(channelId, {
      body: message,
    });
    result = { posted: true, body: message };
    // It went through where real messages go: the recorded error is fixed.
    if (settings.announceError && channelId === settings.announce.channelId) {
      await setAnnounceError(viewer.installationId, null);
    }
  } catch (error) {
    if (!(error instanceof PlanewardApiError)) throw error;
    result = {
      posted: false,
      code: announceErrorCode(error),
      error: error.message,
    };
  }
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/dashboard/announce/test")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
