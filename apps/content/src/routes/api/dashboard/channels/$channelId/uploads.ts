import { createFileRoute } from "@tanstack/react-router";

import { dashboardContext } from "@/lib/page-access";
import { handleUpload } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/**
 * Staff with `content.manage`: upload an image to a channel's page.
 * `channelId` is the deliberate admin-target exception: `dashboardContext`
 * accepts it only if it's a recorded channel of the claims' installation.
 */
async function POST(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "content.manage",
  });
  if (!auth.ok) return auth.response;
  const ctx = await dashboardContext(auth.viewer, channelId);
  if (!ctx.ok) return ctx.response;
  return handleUpload(request, ctx);
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/uploads"
)({
  server: {
    handlers: {
      POST: ({ request, params }) => POST(request, params.channelId),
    },
  },
});
