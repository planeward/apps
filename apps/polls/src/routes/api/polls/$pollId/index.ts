import { createFileRoute } from "@tanstack/react-router";

import type { Viewer } from "@repo/planeward/server";

import type { Poll } from "@/db";
import { requireViewer } from "@/lib/planeward";
import { pollRights } from "@/lib/poll-access";
import {
  deletePoll,
  experienceViewer,
  missing,
  notFound,
  parseBody,
  patchNeeds,
  pollPatchSchema,
  pollViews,
  requireChannel,
  updatePoll,
  uuidSchema,
} from "@/lib/polls-server";

/** A 403 unless the viewer may manage (and, for `pin`, pin) this poll. */
function authorizer(viewer: Viewer, needs: { manage: boolean; pin: boolean }) {
  return (poll: Poll) => {
    const rights = pollRights(viewer, poll);
    if (needs.manage && !rights.manage) return missing("polls.manage");
    if (needs.pin && !rights.pin) return missing("polls.manage");
    return null;
  };
}

/**
 * Close, reopen, re-time or pin a poll in the viewer's channel. Closing and
 * the closing time need manage rights (admin, `polls.manage`, or the creator
 * with `polls.create`); pinning needs admin or `polls.manage`.
 */
async function PATCH(request: Request, pollId: string) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const id = uuidSchema.safeParse(pollId);
  if (!id.success) return notFound();
  const body = await parseBody(request, pollPatchSchema);
  if (!body.ok) return body.response;

  // Rights depend on the poll (its creator), so they're checked on the
  // locked row.
  const result = await updatePoll(
    { installationId: viewer.installationId, channelId: channel.channelId },
    id.data,
    body.data,
    authorizer(viewer, patchNeeds(body.data))
  );
  if (!result.ok) return result.response;
  const [data] = await pollViews([result.poll], viewer.sub, (poll) =>
    experienceViewer(viewer, poll)
  );
  return Response.json({ data });
}

/** Delete a poll in the viewer's channel: manage rights. */
async function DELETE(request: Request, pollId: string) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const id = uuidSchema.safeParse(pollId);
  if (!id.success) return notFound();

  return deletePoll(
    { installationId: viewer.installationId, channelId: channel.channelId },
    id.data,
    authorizer(viewer, { manage: true, pin: false })
  );
}

export const Route = createFileRoute("/api/polls/$pollId/")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.pollId),
      DELETE: ({ request, params }) => DELETE(request, params.pollId),
    },
  },
});
