import { createFileRoute } from "@tanstack/react-router";

import type { AppWebhookEnvelope } from "@planeward/sdk/server";

import { getDb } from "@/db";
import {
  applyXpDecision,
  forgetMessage,
  getSettings,
  recordMessage,
  setMemberHidden,
} from "@/lib/levels-server";
import { xpDecision } from "@/lib/levels/xp";
import { handlePlanewardWebhook } from "@/lib/planeward";

/**
 * Turns community activity into XP. Every id here comes from the signed
 * envelope; badge and notification calls use
 * `planewardForInstallation(envelope.installationId)` (in levels-server).
 */
async function onEvent(envelope: AppWebhookEnvelope): Promise<void> {
  const { installationId } = envelope;

  switch (envelope.event) {
    case "community.membership.revoked":
    case "community.membership.suspended":
      await setMemberHidden(installationId, envelope.data.id, true);
      return;
    case "community.membership.granted":
    case "community.membership.resumed":
    case "community.membership.complimentary":
      await setMemberHidden(installationId, envelope.data.id, false);
      return;
    case "community.message.created": {
      const { data } = envelope;
      if (data.authorKind === "member" && data.memberId) {
        await recordMessage(installationId, {
          messageId: data.id,
          memberId: data.memberId,
          channelId: data.channelId,
          createdAt: new Date(data.createdAt),
        });
      }
      break;
    }
  }

  const { rules } = await getSettings(getDb(), installationId);
  const decision = xpDecision(envelope, rules);
  if (decision) {
    await applyXpDecision(installationId, decision, {
      displayName:
        envelope.event === "community.message.created"
          ? envelope.data.authorName
          : undefined,
    });
  }

  if (envelope.event === "community.message.deleted") {
    await forgetMessage(installationId, envelope.data.id);
  }
}

/**
 * Signed webhooks from Planeward. The handler verifies the signature, dedupes
 * on `x-planeward-delivery`, and stores `app.installed` / `app.uninstalled`,
 * then runs `onEvent`. Throwing from `onEvent` releases the delivery so
 * Planeward's retry runs it again; XP and badge work is idempotent.
 */
function POST(request: Request) {
  return handlePlanewardWebhook(request, { onEvent });
}

export const Route = createFileRoute("/api/webhooks/planeward")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
