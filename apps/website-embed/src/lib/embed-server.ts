import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { env } from "@repo/planeward/env";
import type { Viewer } from "@repo/planeward/server";

import { embedConfigs, getDb, type EmbedConfig } from "@/db";

import { jsonError } from "./api";
import type { EmbedConfigInput } from "./embed-config";
import { knownLaunchOnly, parseEmbedUrl } from "./embed-url";
import type { FramabilityResult } from "./framability";
import { checkFramability } from "./framability-check";
import type { AppPermission } from "./permissions";
import type { EmbedConfigJson } from "./types";

export function hasPermission(viewer: Viewer, key: AppPermission): boolean {
  return viewer.permissions.includes(key);
}

/** Experience routes only work inside a channel. */
export function requireChannel(
  viewer: Viewer
): { ok: true; channelId: string } | { ok: false; response: Response } {
  if (!viewer.channelId) {
    return {
      ok: false,
      response: jsonError(400, "Open this app from its community channel."),
    };
  }
  return { ok: true, channelId: viewer.channelId };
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

/** Origins a channel may never show: this app and the Planeward host. */
export function blockedOrigins(request: Request) {
  return {
    appOrigin: new URL(request.url).origin,
    planewardOrigin: new URL(env.PLANEWARD_BASE_URL).origin,
  };
}

export function toConfigJson(row: EmbedConfig): EmbedConfigJson {
  return {
    title: row.title,
    description: row.description,
    url: row.url,
    mode: row.mode,
    codesEnabled: row.codesEnabled,
    lowPoolThreshold: row.lowPoolThreshold,
    framability: row.framability,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function loadConfig(
  installationId: string,
  channelId: string
): Promise<EmbedConfig | null> {
  const [row] = await getDb()
    .select()
    .from(embedConfigs)
    .where(
      and(
        eq(embedConfigs.installationId, installationId),
        eq(embedConfigs.channelId, channelId)
      )
    )
    .limit(1);
  return row ?? null;
}

/** Run the server-side framability check for a URL staff typed. */
export async function checkUrl(
  request: Request,
  url: string
): Promise<
  { ok: true; result: FramabilityResult } | { ok: false; response: Response }
> {
  const origins = blockedOrigins(request);
  const parsed = parseEmbedUrl(url, origins);
  if (!parsed.ok) return { ok: false, response: jsonError(400, parsed.error) };
  return { ok: true, result: await checkFramability(parsed.url.href, origins) };
}

/**
 * Validate and store a channel's config. The URL is checked on the server
 * when it changes, and the result is kept for staff to see. A claude.ai URL
 * can't be saved in Embed mode: it never loads in a frame.
 */
export async function saveConfig(
  request: Request,
  scope: { installationId: string; channelId: string; updatedBy: string },
  input: EmbedConfigInput
): Promise<
  { ok: true; config: EmbedConfig } | { ok: false; response: Response }
> {
  const origins = blockedOrigins(request);
  const parsed = parseEmbedUrl(input.url, origins);
  if (!parsed.ok) return { ok: false, response: jsonError(400, parsed.error) };
  const url = parsed.url.href;
  if (input.mode === "embed" && knownLaunchOnly(parsed.url.hostname)) {
    return {
      ok: false,
      response: jsonError(
        400,
        "claude.ai can't be shown inside another site. Use a Launch card."
      ),
    };
  }

  const existing = await loadConfig(scope.installationId, scope.channelId);
  const framability =
    existing?.url === url && existing.framability
      ? existing.framability
      : await checkFramability(url, origins);

  const values = {
    title: input.title,
    description: input.description,
    url,
    mode: input.mode,
    codesEnabled: input.codesEnabled,
    lowPoolThreshold: input.lowPoolThreshold,
    framability,
    updatedBy: scope.updatedBy,
    updatedAt: new Date(),
  };
  const [config] = await getDb()
    .insert(embedConfigs)
    .values({
      installationId: scope.installationId,
      channelId: scope.channelId,
      ...values,
    })
    .onConflictDoUpdate({
      target: [embedConfigs.installationId, embedConfigs.channelId],
      set: values,
    })
    .returning();
  return { ok: true, config: config! };
}
