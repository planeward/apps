import { createFileRoute } from "@tanstack/react-router";

import { purgeChannel } from "@/lib/channel-cleanup";
import { handlePlanewardWebhook } from "@/lib/planeward";

/**
 * Signed webhooks from Planeward. The handler verifies the signature, dedupes
 * on `x-planeward-delivery`, and stores `app.installed` / `app.uninstalled`,
 * then runs `onEvent`. Throwing from `onEvent` releases the delivery so
 * Planeward's retry runs it again.
 *
 * `app.channel_removed` (staff deleted the app's channel, or uninstalled the
 * app) deletes that channel's threads, comments, reactions, heading and
 * images. The ids come from the signed envelope.
 */
function POST(request: Request) {
  return handlePlanewardWebhook(request, {
    onEvent: async (envelope) => {
      if (envelope.event !== "app.channel_removed") return;
      const removed = await purgeChannel(
        envelope.installationId,
        envelope.data.channelId
      );
      console.info(
        `[threads] channel ${envelope.data.channelId} removed: deleted ${removed.threads} threads and ${removed.images} images.`
      );
    },
  });
}

export const Route = createFileRoute("/api/webhooks/planeward")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
