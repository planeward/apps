import { createFileRoute } from "@tanstack/react-router";

import { experienceContext } from "@/lib/page-access";
import { handleUpload } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/** Upload an image to the channel's page (`content.edit`). */
async function POST(request: Request) {
  const auth = await requireViewer(request, { permission: "content.edit" });
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  return handleUpload(request, ctx);
}

export const Route = createFileRoute("/api/page/uploads")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
