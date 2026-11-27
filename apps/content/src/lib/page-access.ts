import { z } from "zod";

import type { Viewer } from "@repo/planeward/server";

import { jsonError } from "./api";
import { channelExists } from "./channels";
import type { Actor, PageScope } from "./page-server";

export type PageContext = { viewer: Viewer; scope: PageScope; actor: Actor };

type ContextResult =
  ({ ok: true } & PageContext) | { ok: false; response: Response };

function context(viewer: Viewer, channelId: string): ContextResult {
  return {
    ok: true,
    viewer,
    scope: { installationId: viewer.installationId, channelId },
    actor: { id: viewer.sub, name: viewer.name },
  };
}

/**
 * Experience routes: the page of the token's own channel. Call after
 * `requireViewer`; both ids come from the verified claims.
 */
export function experienceContext(viewer: Viewer): ContextResult {
  if (!viewer.channelId) {
    return {
      ok: false,
      response: jsonError(400, "Pages are only available in a channel."),
    };
  }
  return context(viewer, viewer.channelId);
}

const channelIdSchema = z.string().min(1).max(200);

/**
 * Dashboard routes, after `requireViewer(request, { role: "admin" })`.
 *
 * The deliberate admin-target exception (like the template's `/api/announce`):
 * staff pick the channel in the URL. The installation still comes from the
 * claims, and only a channel recorded for that installation is accepted:
 * `channels` rows come from signed `app.channel_added` webhooks and verified
 * experience tokens, never from a request.
 */
export async function dashboardContext(
  viewer: Viewer,
  channelId: string
): Promise<ContextResult> {
  const parsed = channelIdSchema.safeParse(channelId);
  if (
    !parsed.success ||
    !(await channelExists(viewer.installationId, parsed.data))
  ) {
    return { ok: false, response: jsonError(404, "Channel not found.") };
  }
  return context(viewer, parsed.data);
}
