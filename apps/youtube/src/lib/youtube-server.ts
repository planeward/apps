import { and, eq } from "drizzle-orm";
import { z } from "zod";

import type { Viewer } from "@repo/planeward/server";

import { appChannels, getDb, type ViewerKind } from "@/db";

import { jsonError } from "./api";
import type { AppPermission } from "./permissions";

/** The series a request acts on: always from claims or a checked channel. */
export type SeriesTarget = { installationId: string; channelId: string };

export const uuidSchema = z.uuid();

export function hasPermission(viewer: Viewer, key: AppPermission): boolean {
  return viewer.permissions.includes(key);
}

/** Staff watching in a channel are tracked apart from members. */
export function viewerKind(viewer: Viewer): ViewerKind {
  return viewer.role === "admin" ? "staff" : "member";
}

/** Experience routes only work inside a channel. */
export function requireChannel(
  viewer: Viewer
): { ok: true; target: SeriesTarget } | { ok: false; response: Response } {
  if (!viewer.channelId) {
    return {
      ok: false,
      response: jsonError(400, "The series is only available in a channel."),
    };
  }
  return {
    ok: true,
    target: {
      installationId: viewer.installationId,
      channelId: viewer.channelId,
    },
  };
}

/**
 * Dashboard routes pick a channel from the URL. That is the deliberate
 * admin-target exception (like `/api/announce` in the template): the
 * installation still comes from the verified claims, and the channel is
 * accepted only if it is one of this installation's app channels in
 * `app_channels`, filled by signed `app.channel_added` webhooks and verified
 * experience tokens.
 */
export async function requireAppChannel(
  viewer: Viewer,
  channelId: string
): Promise<
  { ok: true; target: SeriesTarget } | { ok: false; response: Response }
> {
  const [channel] = await getDb()
    .select({ channelId: appChannels.channelId })
    .from(appChannels)
    .where(
      and(
        eq(appChannels.installationId, viewer.installationId),
        eq(appChannels.channelId, channelId)
      )
    )
    .limit(1);
  if (!channel)
    return { ok: false, response: jsonError(404, "Channel not found.") };
  return {
    ok: true,
    target: { installationId: viewer.installationId, channelId },
  };
}

/** Remember a channel seen in a verified experience token. */
export async function registerChannel(target: SeriesTarget): Promise<void> {
  await getDb().insert(appChannels).values(target).onConflictDoNothing();
}

/** Parse a JSON body with `schema`, or a 400 with the first issue. */
export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return {
      ok: false,
      response: jsonError(
        400,
        parsed.error.issues[0]?.message ?? "Invalid request."
      ),
    };
  }
  return { ok: true, data: parsed.data };
}
