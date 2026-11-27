import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { PlanewardApiError } from "@planeward/sdk/server";

import { jsonError, parseBody } from "@/lib/api";
import { AdjustError, adjustXp } from "@/lib/levels-server";
import { planewardForViewer, requireViewer } from "@/lib/planeward";

const adjustSchema = z.object({
  memberId: z.string().trim().min(1).max(128),
  amount: z
    .number()
    .int()
    .min(-100_000)
    .max(100_000)
    .refine((value) => value !== 0, "Enter an amount other than 0."),
  reason: z.string().trim().min(1, "Add a reason.").max(200),
});

/**
 * Give or take XP (`xp.adjust`). The installation comes from the claims. The
 * target `memberId` is a deliberate exception to "ids from claims only" (like
 * the template's announce target): staff pick whom to adjust, and the member
 * is looked up through this installation's API client first, so an id from
 * another community is a 404.
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "xp.adjust",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;

  const body = await parseBody(request, adjustSchema);
  if (!body.ok) return body.response;
  const { memberId, amount, reason } = body.data;

  let displayName: string;
  try {
    const { data } =
      await planewardForViewer(viewer).community.members.get(memberId);
    displayName = data.displayName;
  } catch (error) {
    if (error instanceof PlanewardApiError) {
      return jsonError(
        error.status,
        error.status === 404 ? "Member not found." : error.message
      );
    }
    throw error;
  }

  try {
    const result = await adjustXp(viewer.installationId, {
      memberId,
      amount,
      reason,
      actorName: viewer.name,
      displayName,
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AdjustError) return jsonError(400, error.message);
    throw error;
  }
}

export const Route = createFileRoute("/api/dashboard/adjust")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
