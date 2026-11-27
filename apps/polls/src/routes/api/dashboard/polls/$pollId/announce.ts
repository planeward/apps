import { createFileRoute } from "@tanstack/react-router";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { PlanewardApiError } from "@planeward/sdk/server";

import { appChannels, getDb, pollOptions } from "@/db";
import { announcementBody } from "@/lib/announce";
import { jsonError } from "@/lib/api";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import { INTRO_MAX } from "@/lib/poll-constants";
import { findPoll, notFound, parseBody, uuidSchema } from "@/lib/polls-server";

const announceSchema = z.object({
  channelId: z.string().trim().min(1, "Pick a channel.").max(64),
  intro: z
    .string()
    .trim()
    .max(INTRO_MAX, `Keep the intro under ${INTRO_MAX} characters.`)
    .optional(),
});

/**
 * Staff with `announce.send`: post a poll to a text channel as the app
 * (COMMUNITY_MESSAGES_WRITE). The poll comes from the claims' installation.
 * The target `channelId` comes from the body, the same deliberate exception
 * as the template's `/api/announce`: Planeward enforces which channels the
 * app may post to.
 */
async function POST(request: Request, pollId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "announce.send",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const id = uuidSchema.safeParse(pollId);
  if (!id.success) return notFound();
  const body = await parseBody(request, announceSchema);
  if (!body.ok) return body.response;

  const poll = await findPoll(
    { installationId: viewer.installationId },
    id.data
  );
  if (!poll) return notFound();
  const [options, [channel]] = await Promise.all([
    getDb()
      .select({ label: pollOptions.label })
      .from(pollOptions)
      .where(eq(pollOptions.pollId, poll.id))
      .orderBy(asc(pollOptions.position)),
    getDb()
      .select({ name: appChannels.name })
      .from(appChannels)
      .where(
        and(
          eq(appChannels.installationId, viewer.installationId),
          eq(appChannels.channelId, poll.channelId)
        )
      )
      .limit(1),
  ]);

  const message = announcementBody(
    {
      question: poll.question,
      options: options.map((option) => option.label),
      multiple: poll.multiple,
      maxChoices: poll.maxChoices,
      closesAt: poll.closesAt,
      channelName: channel?.name ?? null,
    },
    { intro: body.data.intro }
  );

  try {
    const { data } = await planewardForViewer(viewer).community.messages.create(
      body.data.channelId,
      { body: message }
    );
    return Response.json({ data }, { status: 201 });
  } catch (error) {
    if (error instanceof PlanewardApiError) {
      return jsonError(error.status, error.message);
    }
    throw error;
  }
}

export const Route = createFileRoute("/api/dashboard/polls/$pollId/announce")({
  server: {
    handlers: { POST: ({ request, params }) => POST(request, params.pollId) },
  },
});
