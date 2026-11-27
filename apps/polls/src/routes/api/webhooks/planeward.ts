import { createFileRoute } from "@tanstack/react-router";

import { appChannels, getDb } from "@/db";
import { purgeChannel } from "@/lib/channels-server";
import { handlePlanewardWebhook } from "@/lib/planeward";

/**
 * Signed webhooks from Planeward. The handler verifies the signature, dedupes
 * on `x-planeward-delivery`, and stores `app.installed` / `app.uninstalled`,
 * then runs `onEvent`. Throwing from `onEvent` releases the delivery so
 * Planeward's retry runs it again. The ids come from the signed envelope.
 *
 * - `app.channel_added` records the channel (name, category), which dashboard
 *   routes accept as a target.
 * - `app.channel_removed` (staff deleted the app's channel, or uninstalled
 *   the app) deletes that channel's polls, with their options and votes.
 */
function POST(request: Request) {
  return handlePlanewardWebhook(request, {
    onEvent: async (envelope) => {
      switch (envelope.event) {
        case "app.channel_added": {
          const { data } = envelope;
          const values = {
            name: data.channelName,
            categoryId: data.categoryId,
          };
          await getDb()
            .insert(appChannels)
            .values({
              installationId: envelope.installationId,
              channelId: data.channelId,
              addedAt: new Date(data.addedAt),
              ...values,
            })
            .onConflictDoUpdate({
              target: [appChannels.installationId, appChannels.channelId],
              set: values,
            });
          return;
        }
        case "app.channel_removed": {
          const removed = await purgeChannel(
            envelope.installationId,
            envelope.data.channelId
          );
          console.info(
            `[polls] channel ${envelope.data.channelId} removed: deleted ${removed.polls} polls.`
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
