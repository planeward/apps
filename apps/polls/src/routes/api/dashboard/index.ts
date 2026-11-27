import { createFileRoute } from "@tanstack/react-router";
import { and, countDistinct, desc, eq, gte, sql } from "drizzle-orm";

import {
  getDb,
  installations,
  pollBallots,
  polls,
  webhookDeliveries,
} from "@/db";
import { requireViewer } from "@/lib/planeward";
import type { DashboardStats } from "@/lib/types";

// Computed by Postgres: a JS Date inside a raw `sql` fragment isn't
// serialized by postgres.js (only typed column comparisons map it).
const MONTH_AGO = sql`now() - interval '30 days'`;

/** Staff only: stats, this installation's record and its recent webhook deliveries. */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;
  const db = getDb();

  const [[installation], deliveries, [pollStats], [ballotStats]] =
    await Promise.all([
      db
        .select()
        .from(installations)
        .where(eq(installations.id, installationId))
        .limit(1),
      db
        .select()
        .from(webhookDeliveries)
        .where(eq(webhookDeliveries.installationId, installationId))
        .orderBy(desc(webhookDeliveries.receivedAt))
        .limit(20),
      db
        .select({
          total: sql<number>`count(*)::int`,
          open: sql<number>`(count(*) filter (where ${polls.closedAt} is null and (${polls.closesAt} is null or ${polls.closesAt} > now())))::int`,
        })
        .from(polls)
        .where(eq(polls.installationId, installationId)),
      db
        .select({
          ballots: sql<number>`count(*)::int`,
          voters: countDistinct(pollBallots.voterId),
        })
        .from(pollBallots)
        .where(
          and(
            eq(pollBallots.installationId, installationId),
            gte(pollBallots.createdAt, MONTH_AGO)
          )
        ),
    ]);

  const stats: DashboardStats = {
    polls: pollStats?.total ?? 0,
    openPolls: pollStats?.open ?? 0,
    ballots30d: ballotStats?.ballots ?? 0,
    voters30d: ballotStats?.voters ?? 0,
  };

  return Response.json({
    data: { installation: installation ?? null, deliveries, stats },
  });
}

export const Route = createFileRoute("/api/dashboard/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
