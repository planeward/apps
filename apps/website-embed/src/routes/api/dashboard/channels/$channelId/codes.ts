import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { jsonError } from "@/lib/api";
import { requireAppChannel } from "@/lib/channels";
import { parseCodes } from "@/lib/code-import";
import { poolHealth } from "@/lib/codes";
import { importCodes, listCodes, poolCounts } from "@/lib/codes-store";
import { DEFAULT_LOW_POOL_THRESHOLD } from "@/lib/embed-config";
import { loadConfig, parseBody } from "@/lib/embed-server";
import { requireViewer } from "@/lib/planeward";
import type { ImportResultJson } from "@/lib/types";

/*
 * Dashboard tokens carry no channel, so `$channelId` comes from the URL. This
 * is the deliberate exception to "scope by claims only", like the template's
 * `/api/announce`: the installation still comes from the claims, and the
 * channel counts only if `(installationId, channelId)` is in `app_channels`.
 */

const querySchema = z.object({
  filter: z
    .enum(["all", "available", "claimed", "lapsed", "revoked"])
    .catch("all"),
  search: z.string().trim().max(128).catch(""),
  offset: z.coerce.number().int().min(0).max(100_000).catch(0),
});

/** 5000 codes of 128 characters, plus CSV columns, fits comfortably. */
const importSchema = z.object({
  text: z.string().max(2_000_000, "That file is too large. Split it up."),
});

/** Staff with `codes.manage`: a page of the channel's codes, masked. */
async function GET(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "codes.manage",
  });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;
  const channel = await requireAppChannel(installationId, channelId);
  if (!channel.ok) return channel.response;

  const params = new URL(request.url).searchParams;
  const query = querySchema.parse({
    filter: params.get("filter") ?? undefined,
    search: params.get("search") ?? undefined,
    offset: params.get("offset") ?? undefined,
  });
  const scope = { installationId, channelId };
  const [page, counts, config] = await Promise.all([
    listCodes(scope, query),
    poolCounts(scope),
    loadConfig(installationId, channelId),
  ]);
  return Response.json(
    {
      ...page,
      pool: poolHealth(
        counts,
        config?.lowPoolThreshold ?? DEFAULT_LOW_POOL_THRESHOLD
      ),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/** Staff with `codes.manage`: import pasted lines or a CSV into the pool. */
async function POST(request: Request, channelId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "codes.manage",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = await requireAppChannel(viewer.installationId, channelId);
  if (!channel.ok) return channel.response;
  const body = await parseBody(request, importSchema);
  if (!body.ok) return body.response;

  const parsed = parseCodes(body.data.text);
  if (parsed.error) return jsonError(400, parsed.error);
  if (parsed.codes.length === 0) {
    return jsonError(
      400,
      parsed.invalid.length > 0
        ? `No valid codes found. Line ${parsed.invalid[0]!.line}: ${parsed.invalid[0]!.reason}`
        : "Paste at least one code."
    );
  }

  const { added } = await importCodes(
    { installationId: viewer.installationId, channelId },
    parsed.codes,
    viewer.sub
  );
  const result: ImportResultJson = {
    added,
    duplicates: parsed.duplicates,
    existing: parsed.codes.length - added,
    invalid: parsed.invalid.slice(0, 20),
  };
  return Response.json({ data: result }, { status: 201 });
}

export const Route = createFileRoute(
  "/api/dashboard/channels/$channelId/codes"
)({
  server: {
    handlers: {
      GET: ({ request, params }) => GET(request, params.channelId),
      POST: ({ request, params }) => POST(request, params.channelId),
    },
  },
});
