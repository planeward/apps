import { createFileRoute } from "@tanstack/react-router";

import { experienceContext } from "@/lib/page-access";
import { handleDiscard } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/** Discard the draft's unpublished changes (`content.edit`), given `baseVersion`. */
async function POST(request: Request) {
  const auth = await requireViewer(request, { permission: "content.edit" });
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  return handleDiscard(request, ctx);
}

export const Route = createFileRoute("/api/page/discard")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
