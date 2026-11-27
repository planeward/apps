import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { seriesEditor } from "@/lib/series-server";
import { requireChannel } from "@/lib/youtube-server";

/** Import a playlist in place: staff with `series.edit`. Needs YOUTUBE_API_KEY. */
async function POST(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "series.edit",
  });
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  return seriesEditor.importPlaylist(request, channel.target);
}

export const Route = createFileRoute("/api/series/import")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
