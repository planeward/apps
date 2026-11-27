import { createFileRoute } from "@tanstack/react-router";

import { dashboardContext } from "@/lib/page-access";
import { handleGetPage } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/**
 * Staff only: one channel's published page and status. `channelId` is the
 * deliberate admin-target exception: `dashboardContext` accepts it only if
 * it's a recorded channel of the claims' installation.
 */
async function GET(request: Request, channelId: string) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const ctx = await dashboardContext(auth.viewer, channelId);
  if (!ctx.ok) return ctx.response;
  return handleGetPage(ctx, { withStatus: true });
}

export const Route = createFileRoute("/api/dashboard/channels/$channelId/")({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.channelId),
    },
  },
});
