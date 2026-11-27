import { createFileRoute } from "@tanstack/react-router";

import { getDb } from "@/db";
import { parseBody } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/levels-server";
import { rulesSchema } from "@/lib/levels/xp";
import { requireViewer } from "@/lib/planeward";

/** Staff only: XP per activity and the daily chat cap. */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;

  const { rules } = await getSettings(getDb(), auth.viewer.installationId);
  return Response.json({ rules }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Save the XP rules (`levels.manage`). They apply to new activity; entries
 * already in the ledger keep the XP they were given.
 */
async function PUT(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "levels.manage",
  });
  if (!auth.ok) return auth.response;

  const body = await parseBody(request, rulesSchema);
  if (!body.ok) return body.response;

  const { rules } = await saveSettings(auth.viewer.installationId, {
    rules: body.data,
  });
  return Response.json({ rules }, { headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/dashboard/rules")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      PUT: ({ request }) => PUT(request),
    },
  },
});
