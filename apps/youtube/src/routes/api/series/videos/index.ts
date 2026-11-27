import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import { seriesEditor } from "@/lib/series-server";
import { requireChannel } from "@/lib/youtube-server";

/** Add pasted video URLs in place: staff with `series.edit`. */
async function POST(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "series.edit",
  });
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  return seriesEditor.addVideos(request, channel.target);
}

export const Route = createFileRoute("/api/series/videos/")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
