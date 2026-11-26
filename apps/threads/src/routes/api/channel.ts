import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { channelSettings, getDb } from "@/db";
import {
  CHANNEL_DESCRIPTION_MAX,
  CHANNEL_TITLE_MAX,
  DEFAULT_CHANNEL_PAGE,
} from "@/lib/channel-page";
import { requireViewer } from "@/lib/planeward";
import { parseBody, requireChannel } from "@/lib/threads-server";

const channelPageSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the page a title.")
    .max(
      CHANNEL_TITLE_MAX,
      `Keep the title under ${CHANNEL_TITLE_MAX} characters.`
    ),
  description: z
    .string()
    .trim()
    .max(
      CHANNEL_DESCRIPTION_MAX,
      `Keep the description under ${CHANNEL_DESCRIPTION_MAX} characters.`
    ),
});

async function load(installationId: string, channelId: string) {
  const [row] = await getDb()
    .select()
    .from(channelSettings)
    .where(
      and(
        eq(channelSettings.installationId, installationId),
        eq(channelSettings.channelId, channelId)
      )
    )
    .limit(1);
  return row
    ? { title: row.title, description: row.description, custom: true }
    : DEFAULT_CHANNEL_PAGE;
}

/** The viewer's channel heading and description. */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  return Response.json({
    data: await load(auth.viewer.installationId, channel.channelId),
  });
}

/** Set the viewer's channel heading: needs `threads.moderate`. */
async function PUT(request: Request) {
  const auth = await requireViewer(request, { permission: "threads.moderate" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const body = await parseBody(request, channelPageSchema);
  if (!body.ok) return body.response;

  const values = {
    title: body.data.title,
    description: body.data.description,
    updatedBy: viewer.sub,
    updatedAt: new Date(),
  };
  // Installation and channel come from the verified token.
  await getDb()
    .insert(channelSettings)
    .values({
      installationId: viewer.installationId,
      channelId: channel.channelId,
      ...values,
    })
    .onConflictDoUpdate({
      target: [channelSettings.installationId, channelSettings.channelId],
      set: values,
    });
  return Response.json({
    data: await load(viewer.installationId, channel.channelId),
  });
}

export const Route = createFileRoute("/api/channel")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      PUT: ({ request }) => PUT(request),
    },
  },
});
