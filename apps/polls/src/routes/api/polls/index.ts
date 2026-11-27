import { createFileRoute } from "@tanstack/react-router";

import { getDb, polls } from "@/db";
import { jsonError } from "@/lib/api";
import { requireViewer } from "@/lib/planeward";
import { pollRights } from "@/lib/poll-access";
import { parsePollInput } from "@/lib/poll-input";
import {
  createPoll,
  experienceViewer,
  inScope,
  missing,
  offsetSchema,
  PAGE_SIZE,
  pollOrder,
  pollViews,
  rememberChannel,
  requireChannel,
} from "@/lib/polls-server";

/** The viewer's channel's polls: pinned first, then newest, 20 per page. */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const offset = offsetSchema.parse(
    new URL(request.url).searchParams.get("offset") ?? undefined
  );

  const scope = {
    installationId: viewer.installationId,
    channelId: channel.channelId,
  };
  const [rows] = await Promise.all([
    getDb()
      .select()
      .from(polls)
      .where(inScope(scope))
      .orderBy(...pollOrder)
      .limit(PAGE_SIZE + 1)
      .offset(offset),
    rememberChannel(scope.installationId, scope.channelId),
  ]);

  const data = await pollViews(rows.slice(0, PAGE_SIZE), viewer.sub, (poll) =>
    experienceViewer(viewer, poll)
  );
  return Response.json({
    data,
    nextOffset: rows.length > PAGE_SIZE ? offset + PAGE_SIZE : null,
    rights: { create: pollRights(viewer).create },
  });
}

/** Start a poll in the viewer's channel: the admin role or `polls.create`. */
async function POST(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  // An OR check (admins get no community keys), so not `permission:`.
  if (!pollRights(viewer).create) return missing("polls.create");
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;

  const input = parsePollInput(
    await request.json().catch(() => null),
    new Date()
  );
  if (!input.ok) return jsonError(400, input.error);

  // Installation, channel and creator come from the verified token.
  await rememberChannel(viewer.installationId, channel.channelId);
  const poll = await createPoll(
    { installationId: viewer.installationId, channelId: channel.channelId },
    { id: viewer.sub, name: viewer.name, role: viewer.role },
    input.data
  );
  const [data] = await pollViews([poll], viewer.sub, (row) =>
    experienceViewer(viewer, row)
  );
  return Response.json({ data }, { status: 201 });
}

export const Route = createFileRoute("/api/polls/")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      POST: ({ request }) => POST(request),
    },
  },
});
