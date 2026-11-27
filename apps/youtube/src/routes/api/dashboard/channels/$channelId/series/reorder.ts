import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { seriesEditor } from "@/lib/series-server";
import { requireAppChannel } from "@/lib/youtube-server";

/**
 * Reorder videos and regroup them into sections: needs `videos.manage`. The
 * channel comes from the URL (the admin-target exception) and must be in
 * `app_channels`.
 */
async function POST(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "videos.manage",
  });
  if (!auth.ok) return auth.response;
  const channel = await requireAppChannel(auth.viewer, channelId);
  if (!channel.ok) return channel.response;
  return seriesEditor.reorder(request, channel.target);
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/series/reorder"
)({
  server: {
    handlers: {
      POST: ({ request, params }) => POST(request, params.channelId),
    },
  },
});
