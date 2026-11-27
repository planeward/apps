import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { progressReport } from "@/lib/dashboard-server";
import { requireViewer } from "@/lib/planeward";
import { requireAppChannel } from "@/lib/youtube-server";

const pageSchema = z.coerce.number().int().min(0).max(10_000).catch(0);

/**
 * Staff only: per-video watch counts (the drop-off funnel) and per-viewer
 * completion, 50 viewers per page (`?page=0`). The channel comes from the
 * URL (the admin-target exception) and must be in `app_channels`.
 */
async function GET(request: Request, channelId: string) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const channel = await requireAppChannel(auth.viewer, channelId);
  if (!channel.ok) return channel.response;
  const page = pageSchema.parse(new URL(request.url).searchParams.get("page"));
  return Response.json(
    { data: await progressReport(channel.target, page) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/series/progress"
)({
  server: {
    handlers: { GET: ({ request, params }) => GET(request, params.channelId) },
  },
});
