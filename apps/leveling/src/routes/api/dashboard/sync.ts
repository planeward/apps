import { createFileRoute } from "@tanstack/react-router";

import { syncStep } from "@/lib/levels-server";
import { requireViewer } from "@/lib/planeward";
import type { SyncResultJson } from "@/lib/types";

/**
 * One step of the badge re-sync after a ladder edit (`levels.manage`): badge
 * definitions first, then up to 25 members. The dashboard calls it until
 * `remaining` is 0, so no single request runs into the Workers subrequest
 * limit. Silent: no level-up notifications.
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "levels.manage",
  });
  if (!auth.ok) return auth.response;

  const body: SyncResultJson = await syncStep(auth.viewer.installationId);
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/dashboard/sync")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
