import { createFileRoute } from "@tanstack/react-router";

import { jsonError } from "@/lib/api";
import { isLapsed } from "@/lib/codes";
import { claimCode, membershipOf } from "@/lib/codes-store";
import { loadConfig, requireChannel } from "@/lib/embed-server";
import { requireViewer } from "@/lib/planeward";

/**
 * Claim the viewer's access code in their channel: needs `codes.claim`.
 * Idempotent: a holder always gets the same code back. The holder is the
 * token's `sub`, never anything from the request.
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, { permission: "codes.claim" });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
  const scope = {
    installationId: viewer.installationId,
    channelId: channel.channelId,
  };

  const [config, membership] = await Promise.all([
    loadConfig(scope.installationId, scope.channelId),
    membershipOf(scope.installationId, viewer.sub),
  ]);
  if (!config?.codesEnabled) {
    return jsonError(409, "This channel doesn't hand out access codes.");
  }
  if (isLapsed(membership?.status ?? null)) {
    return jsonError(
      403,
      "Your membership isn't active, so your access code is hidden."
    );
  }

  const result = await claimCode({
    ...scope,
    memberId: viewer.sub,
    memberName: viewer.name,
    holderKind: viewer.role === "admin" ? "staff" : "member",
  });
  switch (result.status) {
    case "claimed":
      return Response.json(
        { data: { code: result.code } },
        { headers: { "Cache-Control": "no-store" } }
      );
    case "revoked":
      return jsonError(409, "Your access code has been turned off.");
    case "empty":
      return jsonError(409, "There are no codes right now. Check back soon.");
  }
}

export const Route = createFileRoute("/api/code/claim")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
