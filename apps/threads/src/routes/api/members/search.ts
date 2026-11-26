import { createFileRoute } from "@tanstack/react-router";

import { PlanewardApiError } from "@planeward/sdk/server";

import { jsonError } from "@/lib/api";
import { planewardForViewer, requireViewer } from "@/lib/planeward";
import type { MentionCandidateJson } from "@/lib/types";

/**
 * Members to @mention, matched by name (COMMUNITY_MEMBERS_READ). Planeward's
 * search never matches email addresses, and only active members are listed.
 */
async function GET(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;

  const search = (new URL(request.url).searchParams.get("q") ?? "")
    .trim()
    .slice(0, 100);

  try {
    const members = await planewardForViewer(
      auth.viewer
    ).community.members.list({ limit: 8, ...(search ? { search } : {}) });
    const data: MentionCandidateJson[] = members.data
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

export const Route = createFileRoute("/api/members/search")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
