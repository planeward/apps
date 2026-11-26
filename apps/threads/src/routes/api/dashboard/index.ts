import { createFileRoute } from "@tanstack/react-router";
import { and, countDistinct, desc, eq, gte, sql } from "drizzle-orm";

import {
  comments,
  getDb,
  installations,
  threads,
  webhookDeliveries,
} from "@/db";
import { requireViewer } from "@/lib/planeward";
import type { DashboardStats } from "@/lib/types";

// Computed by Postgres: a JS Date inside a raw `sql` fragment isn't
// serialized by postgres.js (only typed column comparisons map it).
const WEEK_AGO = sql`now() - interval '7 days'`;
const MONTH_AGO = sql`now() - interval '30 days'`;

/** Staff only: stats, this installation's record and its recent webhook deliveries. */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;
  const db = getDb();

  const [[installation], deliveries, [threadStats], [commentStats], active] =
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
          thisWeek: sql<number>`(count(*) filter (where ${threads.createdAt} >= ${WEEK_AGO}))::int`,
        })
        .from(threads)
        .where(eq(threads.installationId, installationId)),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(comments)
        .where(eq(comments.installationId, installationId)),
      // Members who started a thread or commented in the last 30 days.
      db.select({ count: countDistinct(sql`author_id`) }).from(
        db
          .select({ author_id: threads.authorId })
          .from(threads)
          .where(
            and(
              eq(threads.installationId, installationId),
              gte(threads.createdAt, MONTH_AGO)
            )
          )
          .union(
            db
              .select({ author_id: comments.authorId })
              .from(comments)
              .where(
                and(
                  eq(comments.installationId, installationId),
                  gte(comments.createdAt, MONTH_AGO)
                )
              )
          )
          .as("recent_authors")
      ),
    ]);

  const stats: DashboardStats = {
    threads: threadStats?.total ?? 0,
    threadsThisWeek: threadStats?.thisWeek ?? 0,
    comments: commentStats?.total ?? 0,
    activeMembers: active[0]?.count ?? 0,
  };

  return Response.json({
    data: { installation: installation ?? null, deliveries, stats },
  });
}

export const Route = createFileRoute("/api/dashboard/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
