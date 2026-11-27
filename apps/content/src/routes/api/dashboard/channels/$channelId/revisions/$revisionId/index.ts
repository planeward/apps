import { createFileRoute } from "@tanstack/react-router";

import { dashboardContext } from "@/lib/page-access";
import { handleGetRevision } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/**
 * Staff only: one kept revision of a channel's page. `channelId` is the
 * deliberate admin-target exception: `dashboardContext` accepts it only if
 * it's a recorded channel of the claims' installation.
 */
async function GET(request: Request, channelId: string, revisionId: string) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const ctx = await dashboardContext(auth.viewer, channelId);
  if (!ctx.ok) return ctx.response;
  return handleGetRevision(ctx, revisionId);
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/revisions/$revisionId/"
)({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        GET(request, params.channelId, params.revisionId),
    },
  },
});
