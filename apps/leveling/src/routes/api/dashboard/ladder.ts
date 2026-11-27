import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { getDb } from "@/db";
import { parseBody } from "@/lib/api";
import { ladderOverview } from "@/lib/dashboard-server";
import { getSettings, saveSettings } from "@/lib/levels-server";
import { ladderSchema } from "@/lib/levels/ladder";
import { requireViewer } from "@/lib/planeward";

/** Staff only: the ladder with members per level and the re-sync backlog. */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;

  const settings = await getSettings(getDb(), installationId);
  return Response.json(await ladderOverview(installationId, settings), {
    headers: { "Cache-Control": "no-store" },
  });
}

const putSchema = z.object({ ladder: ladderSchema });

/**
 * Save the ladder (`levels.manage`). Only the database changes here; the
 * dashboard then loops `/api/dashboard/sync` to fix badges in small batches.
 */
async function PUT(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "levels.manage",
  });
  if (!auth.ok) return auth.response;
  const { installationId } = auth.viewer;

  const body = await parseBody(request, putSchema);
  if (!body.ok) return body.response;

  const settings = await saveSettings(installationId, {
    ladder: body.data.ladder,
  });
  return Response.json(await ladderOverview(installationId, settings), {
    headers: { "Cache-Control": "no-store" },
  });
}

export const Route = createFileRoute("/api/dashboard/ladder")({
  server: {
    handlers: {
      GET: ({ request }) => GET(request),
      PUT: ({ request }) => PUT(request),
    },
  },
});
