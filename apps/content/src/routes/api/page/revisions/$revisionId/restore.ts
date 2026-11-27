import { createFileRoute } from "@tanstack/react-router";

import { experienceContext } from "@/lib/page-access";
import { handleRestore } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/** Copy a kept revision into the draft (`content.edit`). Doesn't publish. */
async function POST(request: Request, revisionId: string) {
  const auth = await requireViewer(request, { permission: "content.edit" });
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  return handleRestore(request, ctx, revisionId);
}

export const Route = createFileRoute("/api/page/revisions/$revisionId/restore")(
  {
    server: {
      handlers: {
        POST: ({ request, params }) => POST(request, params.revisionId),
      },
    },
  }
);
