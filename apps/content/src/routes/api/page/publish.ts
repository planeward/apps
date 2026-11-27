import { createFileRoute } from "@tanstack/react-router";

import { experienceContext } from "@/lib/page-access";
import { handlePublish } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/** Publish the channel's draft (`content.edit`), given `baseVersion`. */
async function POST(request: Request) {
  const auth = await requireViewer(request, { permission: "content.edit" });
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  return handlePublish(request, ctx);
}

export const Route = createFileRoute("/api/page/publish")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
