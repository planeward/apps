import { createFileRoute } from "@tanstack/react-router";
import { and, asc, eq, gte, inArray, lte, ne } from "drizzle-orm";

import { getDb, projects, projectStatuses, tasks } from "@/db";
import { isActive, ownedBy, ownerOf, taskJson } from "@/lib/boards-server";
import { rangeBounds, todayUtc } from "@/lib/due";
import { requireViewer } from "@/lib/planeward";
import { myTasksQuerySchema } from "@/lib/task-input";
import type { MyTasksResponse } from "@/lib/types";

const LIMIT = 200;

/**
 * Open tasks (status type isn't `DONE`) across the viewer's active projects,
 * due in `range`: `overdue` (before today), `today`, or `week` (the 7 days
 * after today), in UTC dates.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const owner = ownerOf(auth.viewer);
  const { range } = myTasksQuerySchema.parse({
    range: new URL(request.url).searchParams.get("range") ?? undefined,
  });
  const today = todayUtc();
  const { from, to } = rangeBounds(range, today);

  const rows = await getDb()
    .select({
      task: tasks,
      projectName: projects.name,
      projectColor: projects.color,
      statusName: projectStatuses.name,
      statusType: projectStatuses.type,
    })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .innerJoin(projectStatuses, eq(tasks.statusId, projectStatuses.id))
    .where(
      and(
        eq(tasks.installationId, owner.installationId),
        ownedBy(owner),
        isActive,
        ne(projectStatuses.type, "DONE"),
        lte(tasks.dueDate, to),
        ...(from ? [gte(tasks.dueDate, from)] : [])
      )
    )
    .orderBy(asc(tasks.dueDate), asc(projects.rank), asc(tasks.rank))
    .limit(LIMIT);

  // Each project's first DONE-type column, where "mark done" moves a task.
  const projectIds = [...new Set(rows.map((row) => row.task.projectId))];
  const doneColumns =
    projectIds.length === 0
      ? []
      : await getDb()
          .selectDistinctOn([projectStatuses.projectId], {
            projectId: projectStatuses.projectId,
            id: projectStatuses.id,
          })
          .from(projectStatuses)
          .where(
            and(
              inArray(projectStatuses.projectId, projectIds),
              eq(projectStatuses.type, "DONE")
            )
          )
          .orderBy(asc(projectStatuses.projectId), asc(projectStatuses.rank));
  const doneByProject = new Map(
    doneColumns.map((column) => [column.projectId, column.id])
  );

  const body: MyTasksResponse = {
    data: rows.map(({ task, ...rest }) => ({
      ...taskJson(task),
      ...rest,
      doneStatusId: doneByProject.get(task.projectId) ?? null,
    })),
    range,
    today,
  };
  return Response.json(body);
}

export const Route = createFileRoute("/api/my-tasks")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
