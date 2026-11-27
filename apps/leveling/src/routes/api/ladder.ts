import { createFileRoute } from "@tanstack/react-router";

import { getDb } from "@/db";
import { getSettings } from "@/lib/levels-server";
import { requireViewer } from "@/lib/planeward";
import type { LadderJson } from "@/lib/types";

/** The installation's level ladder and XP rules, for any viewer. */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;

  const { ladder, rules } = await getSettings(
    getDb(),
    auth.viewer.installationId
  );
  const body: LadderJson = { ladder, rules };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/ladder")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
