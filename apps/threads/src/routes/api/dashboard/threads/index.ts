import { createFileRoute } from "@tanstack/react-router";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { PlanewardApiError } from "@planeward/sdk/server";

import { getDb, threads } from "@/db";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import type { DashboardThreadJson } from "@/lib/types";

const PAGE_SIZE = 50;

const querySchema = z.object({
  channelId: z.string().trim().min(1).max(64).optional().catch(undefined),
  offset: z.coerce.number().int().min(0).max(10_000).catch(0),
});

/** Channel names by id (COMMUNITY_MESSAGES_READ); empty when not granted. */
async function channelNames(
  viewer: Parameters<typeof planewardForViewer>[0]
): Promise<Map<string, string>> {
  try {
    const { data } = await planewardForViewer(viewer).community.channels.list();
    return new Map(data.map((channel) => [channel.id, channel.name]));
  } catch (error) {
    if (error instanceof PlanewardApiError) return new Map();
    throw error;
  }
}

/**
 * Staff only: threads across every channel of the installation, newest
 * activity first. The installation comes from the claims. `channelId` is a
 * deliberate exception to "scope by claims only": a dashboard token has no
 * channel, and the filter only narrows rows already scoped to the
 * installation.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const url = new URL(request.url);
  const { channelId, offset } = querySchema.parse({
    channelId: url.searchParams.get("channelId") ?? undefined,
    offset: url.searchParams.get("offset") ?? undefined,
  });

  const [rows, names] = await Promise.all([
    getDb()
      .select({
        id: threads.id,
        channelId: threads.channelId,
        authorId: threads.authorId,
        authorName: threads.authorName,
        title: threads.title,
        pinnedAt: threads.pinnedAt,
        lockedAt: threads.lockedAt,
        editedAt: threads.editedAt,
        createdAt: threads.createdAt,
        lastActivityAt: threads.lastActivityAt,
        commentCount: threads.commentCount,
      })
      .from(threads)
      .where(
        and(
          eq(threads.installationId, viewer.installationId),
          channelId ? eq(threads.channelId, channelId) : undefined
        )
      )
      .orderBy(
        sql`${threads.pinnedAt} is null`,
        desc(threads.pinnedAt),
        desc(threads.lastActivityAt)
      )
      .limit(PAGE_SIZE + 1)
      .offset(offset),
    channelNames(viewer),
  ]);

  const data: DashboardThreadJson[] = rows.slice(0, PAGE_SIZE).map((row) => ({
    ...row,
    pinnedAt: row.pinnedAt?.toISOString() ?? null,
    lockedAt: row.lockedAt?.toISOString() ?? null,
    editedAt: row.editedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    lastActivityAt: row.lastActivityAt.toISOString(),
    channelName: names.get(row.channelId) ?? null,
  }));

  return Response.json({
    data,
    channels: [...names].map(([id, name]) => ({ id, name })),
    nextOffset: rows.length > PAGE_SIZE ? offset + PAGE_SIZE : null,
  });
}

export const Route = createFileRoute("/api/dashboard/threads/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
