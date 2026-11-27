import { createFileRoute } from "@tanstack/react-router";

import { experienceContext } from "@/lib/page-access";
import { handleGetDraft, handleSaveDraft } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/** The channel's draft (`content.edit`). PUT saves it, given `baseVersion`. */
async function GET(request: Request) {
  const auth = await requireViewer(request, { permission: "content.edit" });
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  return handleGetDraft(ctx);
}

async function PUT(request: Request) {
  const auth = await requireViewer(request, { permission: "content.edit" });
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  return handleSaveDraft(request, ctx);
}

export const Route = createFileRoute("/api/page/draft")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      PUT: ({ request }) => PUT(request),
    },
  },
});
