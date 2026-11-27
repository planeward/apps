import { createFileRoute } from "@tanstack/react-router";

import { handlePlanewardWebhook } from "@/lib/planeward";

/**
 * Signed webhooks from Planeward. The handler verifies the signature, dedupes
 * on `x-planeward-delivery`, and stores `app.installed` / `app.uninstalled`.
 * Projects needs no other events: boards are community-wide, so a removed
 * channel doesn't touch them, and uninstalling keeps them for a reinstall.
 */
function POST(request: Request) {
  return handlePlanewardWebhook(request);
}

export const Route = createFileRoute("/api/webhooks/planeward")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
