import { createFileRoute } from "@tanstack/react-router";

import { getDb } from "@/db";
import { leaderboard } from "@/lib/leaderboard-server";
import { getSettings } from "@/lib/levels-server";
import { requireViewer } from "@/lib/planeward";
import type { LeaderboardPeriod } from "@/lib/types";

/**
 * The installation's top members, all-time or over the last 30 days. Hidden
 * (revoked or suspended) members are left out. The viewer's own row comes
 * from `sub` when they're a member outside the top.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const period: LeaderboardPeriod =
    new URL(request.url).searchParams.get("period") === "30d" ? "30d" : "all";
  const { ladder } = await getSettings(getDb(), viewer.installationId);
  const body = await leaderboard(
    viewer.installationId,
    ladder,
    period,
    viewer.role === "member" ? viewer.sub : null
  );
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

export const Route = createFileRoute("/api/leaderboard")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
