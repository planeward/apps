import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { seriesEditor } from "@/lib/series-server";
import { requireAppChannel } from "@/lib/youtube-server";

// The channel comes from the URL (the admin-target exception) and must be in
// `app_channels`; the video must belong to that channel's series.

/** Rename a video or set its notes: needs `videos.manage`. */
async function PATCH(request: Request, channelId: string, videoId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "videos.manage",
  });
  if (!auth.ok) return auth.response;
  const channel = await requireAppChannel(auth.viewer, channelId);
  if (!channel.ok) return channel.response;
  return seriesEditor.updateVideo(request, channel.target, videoId);
}

/** Remove a video and its progress: needs `videos.manage`. */
async function DELETE(request: Request, channelId: string, videoId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "videos.manage",
  });
  if (!auth.ok) return auth.response;
  const channel = await requireAppChannel(auth.viewer, channelId);
  if (!channel.ok) return channel.response;
  return seriesEditor.deleteVideo(channel.target, videoId);
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/series/videos/$videoId"
)({
  server: {
    handlers: {
      PATCH: ({ request, params }) =>
        PATCH(request, params.channelId, params.videoId),
      DELETE: ({ request, params }) =>
        DELETE(request, params.channelId, params.videoId),
    },
  },
});
