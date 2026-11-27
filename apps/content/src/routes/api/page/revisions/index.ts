import { createFileRoute } from "@tanstack/react-router";

import { experienceContext } from "@/lib/page-access";
import { handleListRevisions } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/** The page's kept revisions, newest first (`content.edit`). */
async function GET(request: Request) {
  const auth = await requireViewer(request, { permission: "content.edit" });
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  return handleListRevisions(ctx);
}

export const Route = createFileRoute("/api/page/revisions/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
