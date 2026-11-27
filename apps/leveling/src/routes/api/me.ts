import { createFileRoute } from "@tanstack/react-router";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";

import { getDb, members, xpEntries } from "@/db";
import { recentXp } from "@/lib/leaderboard-server";
import { getSettings } from "@/lib/levels-server";
import { levelProgress } from "@/lib/levels/ladder";
import { requireViewer } from "@/lib/planeward";
import type { MeJson } from "@/lib/types";

const RECENT_ENTRIES = 10;

/**
 * The viewer's own level, rank and recent XP. The member id is the token's
 * `sub`; staff (`role: "admin"`) don't earn XP and get only the ladder.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const { installationId } = viewer;
  const db = getDb();
  const settings = await getSettings(db, installationId);

  if (viewer.role !== "member") {
    const body: MeJson = {
      member: null,
      ladder: settings.ladder,
      rules: settings.rules,
    };
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  }

  const memberId = viewer.sub;
  const where = and(
    eq(members.installationId, installationId),
    eq(members.memberId, memberId)
  );
  const [row] = await db.select().from(members).where(where).limit(1);
  const xp = row?.xp ?? 0;
  const hidden = Boolean(row?.hiddenAt);

  const [xp30d, ahead, recent] = await Promise.all([
    recentXp(installationId, memberId),
    hidden || xp <= 0
      ? Promise.resolve(null)
      : db
          .select({ count: sql<number>`count(*)::int` })
          .from(members)
          .where(
            and(
              eq(members.installationId, installationId),
              isNull(members.hiddenAt),
              gt(members.xp, xp)
            )
          )
          .then(([result]) => result?.count ?? 0),
    db
      .select({
        id: xpEntries.id,
        source: xpEntries.source,
        amount: xpEntries.amount,
        occurredAt: xpEntries.occurredAt,
        reason: xpEntries.reason,
      })
      .from(xpEntries)
      .where(
        and(
          eq(xpEntries.installationId, installationId),
          eq(xpEntries.memberId, memberId),
          isNull(xpEntries.reversedAt)
        )
      )
      .orderBy(desc(xpEntries.occurredAt))
      .limit(RECENT_ENTRIES),
    // Keep the leaderboard name current, from the verified claims.
    row
      ? db
          .update(members)
          .set({ displayName: viewer.name })
          .where(
            and(
              where,
              sql`${members.displayName} is distinct from ${viewer.name}`
            )
          )
      : Promise.resolve(),
  ]);

  const body: MeJson = {
    member: {
      memberId,
      xp,
      xp30d,
      rank: ahead === null ? null : ahead + 1,
      hidden,
      progress: levelProgress(settings.ladder, xp),
      recent: recent.map((entry) => ({
        ...entry,
        occurredAt: entry.occurredAt.toISOString(),
      })),
    },
    ladder: settings.ladder,
    rules: settings.rules,
  };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/me")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
