import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { loadViewerProgress, viewerKey } from "@/lib/progress-server";
import { loadEditorData, seriesEditor } from "@/lib/series-server";
import type { ExperienceData } from "@/lib/types";
import {
  hasPermission,
  registerChannel,
  requireChannel,
} from "@/lib/youtube-server";

/**
 * The viewer's channel series and their own progress. Reading needs only a
 * valid viewer. Also registers the channel in `app_channels` (installation
 * and channel from the verified token), so the dashboard can find it.
 * In-place editors also get videos flagged as removed from the playlist.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const { target } = channel;

  await registerChannel(target);
  const editor =
    viewer.role === "admin" && hasPermission(viewer, "series.edit");
  const [series, progress] = await Promise.all([
    loadEditorData(target, { editor }),
    loadViewerProgress(viewerKey(viewer, target)),
  ]);
  const data: ExperienceData = { ...series, ...progress };
  return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
}

/** In-place settings: staff with the community permission `series.edit`. */
async function PUT(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "series.edit",
  });
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  return seriesEditor.update(request, channel.target);
}

export const Route = createFileRoute("/api/series/")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      PUT: ({ request }) => PUT(request),
    },
  },
});
