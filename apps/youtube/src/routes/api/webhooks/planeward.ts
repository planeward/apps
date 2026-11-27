import { createFileRoute } from "@tanstack/react-router";

import { purgeChannel, rememberChannel } from "@/lib/channel-cleanup";
import { handlePlanewardWebhook } from "@/lib/planeward";

/**
 * Signed webhooks from Planeward. The handler verifies the signature, dedupes
 * on `x-planeward-delivery`, and stores `app.installed` / `app.uninstalled`,
 * then runs `onEvent`. Throwing from `onEvent` releases the delivery so
 * Planeward's retry runs it again. The ids come from the signed envelope.
 *
 * - `app.channel_added` records the channel in `app_channels`, so the
 *   dashboard can list and target it.
 * - `app.channel_removed` (staff deleted the app's channel, or uninstalled
 *   the app) deletes the channel's series, videos and everyone's progress.
 */
function POST(request: Request) {
  return handlePlanewardWebhook(request, {
    onEvent: async (envelope) => {
      switch (envelope.event) {
        case "app.channel_added":
          await rememberChannel(
            envelope.installationId,
            envelope.data.channelId,
            envelope.data.channelName
          );
          return;
        case "app.channel_removed": {
          const removed = await purgeChannel(
            envelope.installationId,
            envelope.data.channelId
          );
          console.info(
            `[youtube] channel ${envelope.data.channelId} removed: deleted ${removed.series} series.`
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
