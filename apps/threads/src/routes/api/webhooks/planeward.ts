import { createFileRoute } from "@tanstack/react-router";

import { handlePlanewardWebhook } from "@/lib/planeward";

/**
 * Signed webhooks from Planeward. The handler verifies the signature, dedupes
 * on `x-planeward-delivery`, and stores `app.installed` / `app.uninstalled`.
 * Threads needs no other events; add an `onEvent` to handle more.
 */
function POST(request: Request) {
  return handlePlanewardWebhook(request);
}

export const Route = createFileRoute("/api/webhooks/planeward")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
