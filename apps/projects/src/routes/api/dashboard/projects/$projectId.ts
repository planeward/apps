import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";

import { getDb, projects } from "@/db";
import {
  notFound,
  parseId,
  projectJson,
  projectStatusList,
  projectTasks,
  sharedOwnerKey,
  statsFor,
  statusJson,
  taskJson,
} from "@/lib/boards-server";
import { requireViewer } from "@/lib/planeward";
import type { SharedBoardJson } from "@/lib/types";

/**
 * Staff with `boards.view`: one shared project with its statuses and tasks,
 * read-only. A project that isn't shared (or was unshared) is a 404.
 */
async function GET(request: Request, projectId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "boards.view",
  });
  if (!auth.ok) return auth.response;
  const id = parseId(projectId);
  if (!id) return notFound("Project");

  const [project] = await getDb()
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.id, id),
        eq(projects.installationId, auth.viewer.installationId),
        eq(projects.sharedWithStaff, true)
      )
    )
    .limit(1);
  if (!project) return notFound("Project");

  const [stats, statuses, rows] = await Promise.all([
    statsFor([project.id]),
    projectStatusList(project.id),
    projectTasks(project.id),
  ]);
  const data: SharedBoardJson = {
    project: {
      ...projectJson(project, stats.get(project.id)),
      owner: sharedOwnerKey(project),
    },
    statuses: statuses.map(statusJson),
    tasks: rows.map(taskJson),
  };
  return Response.json({ data });
}

export const Route = createFileRoute("/api/dashboard/projects/$projectId")({
  server: {
    handlers: { GET: ({ request, params }) => GET(request, params.projectId) },
  },
});
