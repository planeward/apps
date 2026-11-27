import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { progressReportSchema, reportProgress } from "@/lib/progress-server";
import { parseBody, requireChannel } from "@/lib/youtube-server";

/**
 * `{ position, duration, ended?, markWatched? }` from the viewer's player:
 * needs the community permission `progress.track`. The viewer (kind and
 * `sub`), installation and channel come from the verified token.
 */
async function PUT(request: Request, videoId: string) {
  const auth = await requireViewer(request, { permission: "progress.track" });
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  const body = await parseBody(request, progressReportSchema);
  if (!body.ok) return body.response;
  return reportProgress(auth.viewer, channel.target, videoId, body.data);
}

export const Route = createFileRoute("/api/progress/$videoId")({
  server: {
    handlers: { PUT: ({ request, params }) => PUT(request, params.videoId) },
  },
});
