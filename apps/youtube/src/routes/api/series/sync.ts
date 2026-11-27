import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { seriesEditor } from "@/lib/series-server";
import { requireChannel } from "@/lib/youtube-server";

/** Sync the playlist in place: staff with `series.edit`. Needs YOUTUBE_API_KEY. */
async function POST(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "series.edit",
  });
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  return seriesEditor.sync(channel.target);
}

export const Route = createFileRoute("/api/series/sync")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
