import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { seriesEditor } from "@/lib/series-server";
import { requireAppChannel } from "@/lib/youtube-server";

// Dashboard routes take the target channel from the URL: the deliberate
// admin-target exception. The installation comes from the verified claims and
// `requireAppChannel` accepts only this installation's `app_channels`.

/** Staff only: the channel's series for the editor. */
async function GET(request: Request, channelId: string) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const channel = await requireAppChannel(auth.viewer, channelId);
  if (!channel.ok) return channel.response;
  return seriesEditor.get(channel.target);
}

/** Series settings: needs the dashboard permission `videos.manage`. */
async function PUT(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "videos.manage",
  });
  if (!auth.ok) return auth.response;
  const channel = await requireAppChannel(auth.viewer, channelId);
  if (!channel.ok) return channel.response;
  return seriesEditor.update(request, channel.target);
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/series/"
)({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.channelId),
      PUT: ({ request, params }) => PUT(request, params.channelId),
    },
  },
});
