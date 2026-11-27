import { createFileRoute } from "@tanstack/react-router";

import { purgeChannel } from "@/lib/channel-cleanup";
import { upsertChannel } from "@/lib/channels";
import { handlePlanewardWebhook } from "@/lib/planeward";

/**
 * Signed webhooks from Planeward. The handler verifies the signature, dedupes
 * on `x-planeward-delivery`, and stores `app.installed` / `app.uninstalled`,
 * then runs `onEvent`. Throwing from `onEvent` releases the delivery so
 * Planeward's retry runs it again.
 *
 * - `app.channel_added`: record the channel, so the dashboard can list and
 *   edit its page.
 * - `app.channel_removed` (staff deleted the app's channel, or uninstalled
 *   the app): delete that channel's images, page, history and record.
 *
 * The ids come from the signed envelope.
 */
function POST(request: Request) {
  return handlePlanewardWebhook(request, {
    onEvent: async (envelope) => {
      switch (envelope.event) {
        case "app.channel_added":
          await upsertChannel(envelope.installationId, envelope.data);
          return;
        case "app.channel_removed": {
          const removed = await purgeChannel(
            envelope.installationId,
            envelope.data.channelId
          );
          console.info(
            `[content] channel ${envelope.data.channelId} removed: deleted ${removed.revisions} revisions and ${removed.images} images.`
          );
          return;
        }
        default:
          return;
      }
    },
  });
}

export const Route = createFileRoute("/api/webhooks/planeward")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
