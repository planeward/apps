import { createFileRoute } from "@tanstack/react-router";

import { dashboardContext } from "@/lib/page-access";
import { handleGetDraft, handleSaveDraft } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/*
  Staff only: one channel's draft. Reading needs only the admin role; saving
  also needs `content.manage`. `channelId` is the deliberate admin-target
  exception: `dashboardContext` accepts it only if it's a recorded channel of
  the claims' installation.
*/

async function GET(request: Request, channelId: string) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const ctx = await dashboardContext(auth.viewer, channelId);
  if (!ctx.ok) return ctx.response;
  return handleGetDraft(ctx);
}

async function PUT(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "content.manage",
  });
  if (!auth.ok) return auth.response;
  const ctx = await dashboardContext(auth.viewer, channelId);
  if (!ctx.ok) return ctx.response;
  return handleSaveDraft(request, ctx);
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/draft"
)({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.channelId),
      PUT: ({ request, params }) => PUT(request, params.channelId),
    },
  },
});
