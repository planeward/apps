import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import type { Viewer } from "@repo/planeward/server";

import { requireViewer } from "@/lib/planeward";
import {
  castVote,
  experienceViewer,
  findPoll,
  notFound,
  parseBody,
  pollViews,
  requireChannel,
  retractVote,
  uuidSchema,
} from "@/lib/polls-server";

const voteSchema = z.object({
  optionIds: z
    .array(z.uuid({ error: "That option isn't in this poll." }), {
      error: "Pick an option.",
    })
    .max(10, "Pick up to 10 options."),
});

/** The poll after a vote, as this viewer now sees it. */
async function pollResponse(viewer: Viewer, channelId: string, id: string) {
  const poll = await findPoll(
    { installationId: viewer.installationId, channelId },
    id
  );
  if (!poll) return notFound();
  const [data] = await pollViews([poll], viewer.sub, (row) =>
    experienceViewer(viewer, row)
  );
  return Response.json({ data });
}

/** Vote, or change a vote (`polls.vote`). A closed poll answers 409. */
async function PUT(request: Request, pollId: string) {
  const auth = await requireViewer(request, { permission: "polls.vote" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const id = uuidSchema.safeParse(pollId);
  if (!id.success) return notFound();
  const body = await parseBody(request, voteSchema);
  if (!body.ok) return body.response;

  // The voter is the verified viewer; the name is snapshotted for voter lists.
  const failed = await castVote(
    { installationId: viewer.installationId, channelId: channel.channelId },
    id.data,
    {
      id: viewer.sub,
      name: viewer.name,
      installationId: viewer.installationId,
    },
    body.data.optionIds
  );
  return failed ?? pollResponse(viewer, channel.channelId, id.data);
}

/** Remove the viewer's vote (`polls.vote`). A closed poll answers 409. */
async function DELETE(request: Request, pollId: string) {
  const auth = await requireViewer(request, { permission: "polls.vote" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const id = uuidSchema.safeParse(pollId);
  if (!id.success) return notFound();

  const failed = await retractVote(
    { installationId: viewer.installationId, channelId: channel.channelId },
    id.data,
    viewer.sub
  );
  return failed ?? pollResponse(viewer, channel.channelId, id.data);
}

export const Route = createFileRoute("/api/polls/$pollId/vote")({
  server: {
    handlers: {
      PUT: ({ request, params }) => PUT(request, params.pollId),
      DELETE: ({ request, params }) => DELETE(request, params.pollId),
    },
  },
});
