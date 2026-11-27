import { createFileRoute } from "@tanstack/react-router";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, projects } from "@/db";
import {
  isActive,
  projectJson,
  sharedOwnerKey,
  statsFor,
} from "@/lib/boards-server";
import { requireViewer } from "@/lib/planeward";
import type { SharedProjectJson } from "@/lib/types";

const LIMIT = 200;

/** `owner=<member|staff>:<id>`, as returned in each row's `owner`. */
const ownerFilterSchema = z
  .string()
  .regex(/^(member|staff):.+$/)
  .transform((value) => {
    const [kind, ...rest] = value.split(":");
    return { kind: kind as "member" | "staff", id: rest.join(":") };
  })
  .optional()
  .catch(undefined);

/**
 * Staff with `boards.view`: active projects their owners shared with
 * coaches, most recently updated first. Private projects never appear.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "boards.view",
  });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;
  const owner = ownerFilterSchema.parse(
    new URL(request.url).searchParams.get("owner") ?? undefined
  );

  const rows = await getDb()
    .select()
    .from(projects)
    .where(
      and(
        eq(projects.installationId, installationId),
        eq(projects.sharedWithStaff, true),
        isActive,
        ...(owner
          ? [eq(projects.ownerKind, owner.kind), eq(projects.ownerId, owner.id)]
          : [])
      )
    )
    .orderBy(desc(projects.updatedAt))
    .limit(LIMIT);

  const stats = await statsFor(rows.map((row) => row.id));
  const data: SharedProjectJson[] = rows.map((row) => ({
    ...projectJson(row, stats.get(row.id)),
    owner: sharedOwnerKey(row),
  }));
  return Response.json({ data });
}

export const Route = createFileRoute("/api/dashboard/projects/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
