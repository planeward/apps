import { createFileRoute } from "@tanstack/react-router";
import { and, countDistinct, desc, eq, ne, sql } from "drizzle-orm";

import {
  getDb,
  installations,
  projects,
  projectStatuses,
  tasks,
  webhookDeliveries,
} from "@/db";
import { isActive } from "@/lib/boards-server";
import { requireViewer } from "@/lib/planeward";
import type { DashboardStats } from "@/lib/types";

/**
 * Staff only: counts across the installation (no project content), this
 * installation's record and its recent webhook deliveries.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;
  const db = getDb();

  const [[installation], deliveries, [projectStats], [taskStats]] =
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
          active: sql<number>`count(*)::int`,
          owners: countDistinct(
            sql`${projects.ownerKind} || ':' || ${projects.ownerId}`
          ),
          shared: sql<number>`(count(*) filter (where ${projects.sharedWithStaff}))::int`,
        })
        .from(projects)
        .where(and(eq(projects.installationId, installationId), isActive)),
      db
        .select({ open: sql<number>`count(*)::int` })
        .from(tasks)
        .innerJoin(projects, eq(tasks.projectId, projects.id))
        .innerJoin(projectStatuses, eq(tasks.statusId, projectStatuses.id))
        .where(
          and(
            eq(tasks.installationId, installationId),
            isActive,
            ne(projectStatuses.type, "DONE")
          )
        ),
    ]);

  const stats: DashboardStats = {
    activeProjects: projectStats?.active ?? 0,
    owners: projectStats?.owners ?? 0,
    sharedProjects: projectStats?.shared ?? 0,
    openTasks: taskStats?.open ?? 0,
  };

  return Response.json({
    data: { installation: installation ?? null, deliveries, stats },
  });
}

export const Route = createFileRoute("/api/dashboard/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
