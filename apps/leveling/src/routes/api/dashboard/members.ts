import { createFileRoute } from "@tanstack/react-router";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import { PlanewardApiError } from "@planeward/sdk/server";

import { getDb, members } from "@/db";
import { jsonError } from "@/lib/api";
import { getSettings } from "@/lib/levels-server";
import { levelForXp } from "@/lib/levels/ladder";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import type { DashboardMembersJson } from "@/lib/types";

const PAGE_SIZE = 25;

const querySchema = z.object({
  offset: z.coerce.number().int().min(0).max(100_000).catch(0),
  search: z.string().trim().max(100).catch(""),
});

/**
 * Staff only: community members from the Planeward API
 * (COMMUNITY_MEMBERS_READ), with their XP and level from this app. Members
 * without XP yet are listed at 0, so staff can adjust anyone.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const url = new URL(request.url);
  const { offset, search } = querySchema.parse({
    offset: url.searchParams.get("offset") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
  });

  let page;
  try {
    page = await planewardForViewer(viewer).community.members.list({
      limit: PAGE_SIZE,
      offset,
      ...(search ? { search } : {}),
    });
  } catch (error) {
    if (error instanceof PlanewardApiError) {
      return jsonError(error.status, error.message);
    }
    throw error;
  }

  const ids = page.data.map((member) => member.id);
  const db = getDb();
  const [settings, rows] = await Promise.all([
    getSettings(db, viewer.installationId),
    ids.length === 0
      ? Promise.resolve([])
      : db
          .select({
            memberId: members.memberId,
            xp: members.xp,
            hiddenAt: members.hiddenAt,
          })
          .from(members)
          .where(
            and(
              eq(members.installationId, viewer.installationId),
              inArray(members.memberId, ids)
            )
          ),
  ]);
  const byId = new Map(rows.map((row) => [row.memberId, row]));

  const body: DashboardMembersJson = {
    rows: page.data.map((member) => {
      const row = byId.get(member.id);
      const xp = row?.xp ?? 0;
      const level = levelForXp(settings.ladder, xp);
      return {
        memberId: member.id,
        name: member.displayName,
        username: member.username,
        status: member.status,
        xp,
        level,
        levelName: settings.ladder[level - 1]?.name ?? "",
        hidden: Boolean(row?.hiddenAt),
      };
    }),
    total: page.meta.total,
    offset,
    limit: PAGE_SIZE,
  };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/dashboard/members")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
