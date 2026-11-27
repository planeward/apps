import { createFileRoute } from "@tanstack/react-router";

import { PlanewardApiError } from "@planeward/sdk/server";

import { jsonError } from "@/lib/api";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import type { MemberOptionJson } from "@/lib/types";

/**
 * Staff with `codes.manage`: active members to assign a code to, matched by
 * name (COMMUNITY_MEMBERS_READ). Planeward never shares members' emails.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "codes.manage",
  });
  if (!auth.ok) return auth.response;

  const search = (new URL(request.url).searchParams.get("search") ?? "")
    .trim()
    .slice(0, 100);

  try {
    const members = await planewardForViewer(
      auth.viewer
    ).community.members.list({ limit: 10, ...(search ? { search } : {}) });
    const data: MemberOptionJson[] = members.data
      .filter((member) => member.status === "ACTIVE")
      .map((member) => ({
        id: member.id,
        name: member.displayName,
        avatar: member.avatarUrl,
      }));
    return Response.json({ data });
  } catch (error) {
    if (error instanceof PlanewardApiError) {
      return jsonError(error.status, error.message);
    }
    throw error;
  }
}

export const Route = createFileRoute("/api/dashboard/members")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
