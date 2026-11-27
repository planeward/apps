import { createFileRoute } from "@tanstack/react-router";

import { experienceContext } from "@/lib/page-access";
import { handleGetRevision } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/** One kept revision with its images (`content.edit`). */
async function GET(request: Request, revisionId: string) {
  const auth = await requireViewer(request, { permission: "content.edit" });
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  return handleGetRevision(ctx, revisionId);
}

export const Route = createFileRoute("/api/page/revisions/$revisionId/")({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.revisionId),
    },
  },
});
