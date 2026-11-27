import { createFileRoute } from "@tanstack/react-router";

import { rememberChannel } from "@/lib/channels";
import { experienceContext } from "@/lib/page-access";
import { handleGetPage } from "@/lib/page-handlers";
import { requireViewer } from "@/lib/planeward";

/**
 * The channel's published page, for every member who can open the channel.
 * Editors (`content.edit`) also get its status. Records the channel from the
 * verified token, so the dashboard can list it before `app.channel_added`.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const ctx = experienceContext(auth.viewer);
  if (!ctx.ok) return ctx.response;
  await rememberChannel(ctx.scope.installationId, ctx.scope.channelId);
  return handleGetPage(ctx, {
    withStatus: auth.viewer.permissions.includes("content.edit"),
  });
}

export const Route = createFileRoute("/api/page/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
