import { createFileRoute } from "@tanstack/react-router";

import { purgeChannel } from "@/lib/channel-cleanup";
import { upsertWebhookChannel } from "@/lib/channels";
import { membershipOf, setMembership } from "@/lib/codes-store";
import { handlePlanewardWebhook } from "@/lib/planeward";
import {
  dispatchWebhookEvent,
  type WebhookEventStore,
} from "@/lib/webhook-events";

const store: WebhookEventStore = {
  upsertChannel: upsertWebhookChannel,
  purgeChannel,
  getMemberStatus: membershipOf,
  setMemberStatus: setMembership,
};

/**
 * Signed webhooks from Planeward. The handler verifies the signature, dedupes
 * on `x-planeward-delivery`, and stores `app.installed` / `app.uninstalled`,
 * then runs `onEvent`. Throwing from `onEvent` releases the delivery so
 * Planeward's retry runs it again.
 *
 * - `app.channel_added` records the channel, so the dashboard can target it.
 * - `app.channel_removed` (also sent per channel on uninstall) deletes the
 *   channel's codes, config and channel row.
 * - `community.membership.*` (COMMUNITY_MEMBERS_READ) keeps each member's
 *   status: a lapsed member's code is hidden, not revoked.
 */
function POST(request: Request) {
  return handlePlanewardWebhook(request, {
    onEvent: async (envelope) => {
      const result = await dispatchWebhookEvent(envelope, store);
      if (result.handled) {
        console.info(`[website-embed] ${envelope.event}: ${result.action}`);
      }
    },
  });
}

export const Route = createFileRoute("/api/webhooks/planeward")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
