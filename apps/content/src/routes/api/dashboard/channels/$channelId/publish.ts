import { createFileRoute } from "@tanstack/react-router";

import { dashboardContext } from "@/lib/page-access";
import { handlePublish } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/**
 * Staff with `content.manage`: publish one channel's draft. `channelId` is
 * the deliberate admin-target exception: `dashboardContext` accepts it only
 * if it's a recorded channel of the claims' installation.
 */
async function POST(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "content.manage",
  });
  if (!auth.ok) return auth.response;
  const ctx = await dashboardContext(auth.viewer, channelId);
  if (!ctx.ok) return ctx.response;
  return handlePublish(request, ctx);
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/publish"
)({
  server: {
    handlers: {
      POST: ({ request, params }) => POST(request, params.channelId),
    },
  },
});
