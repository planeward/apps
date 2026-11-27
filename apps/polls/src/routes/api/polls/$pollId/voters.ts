import { createFileRoute } from "@tanstack/react-router";

import { jsonError } from "@/lib/api";
import { requireViewer } from "@/lib/planeward";
import {
  findPoll,
  notFound,
  optionVoters,
  requireChannel,
  uuidSchema,
  viewerCanSeeVoters,
} from "@/lib/polls-server";

/**
 * Who voted for each option, up to 50 names per option. Only on public polls
 * whose results the viewer can see; 403 otherwise.
 */
async function GET(request: Request, pollId: string) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const id = uuidSchema.safeParse(pollId);
  if (!id.success) return notFound();

  const poll = await findPoll(
    { installationId: viewer.installationId, channelId: channel.channelId },
    id.data
  );
  if (!poll) return notFound();
  if (!(await viewerCanSeeVoters(viewer, poll))) {
    return jsonError(
      403,
      poll.anonymous
        ? "This poll is anonymous."
        : "Voters show once you can see the results."
    );
  }
  return Response.json({ data: await optionVoters(poll.id) });
}

export const Route = createFileRoute("/api/polls/$pollId/voters")({
  server: {
    handlers: { GET: ({ request, params }) => GET(request, params.pollId) },
  },
});
