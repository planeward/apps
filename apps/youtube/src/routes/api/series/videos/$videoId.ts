import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { seriesEditor } from "@/lib/series-server";
import { requireChannel } from "@/lib/youtube-server";

/** Rename a video or set its notes in place: staff with `series.edit`. */
async function PATCH(request: Request, videoId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "series.edit",
  });
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  return seriesEditor.updateVideo(request, channel.target, videoId);
}

/** Remove a video (and its progress) in place: staff with `series.edit`. */
async function DELETE(request: Request, videoId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "series.edit",
  });
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  return seriesEditor.deleteVideo(channel.target, videoId);
}

export const Route = createFileRoute("/api/series/videos/$videoId")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.videoId),
      DELETE: ({ request, params }) => DELETE(request, params.videoId),
    },
  },
});
