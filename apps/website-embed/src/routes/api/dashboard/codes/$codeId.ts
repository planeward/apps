import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { PlanewardApiError } from "@planeward/sdk/server";

import { jsonError } from "@/lib/api";
import type { CodeAction } from "@/lib/codes";
import { applyCodeAction } from "@/lib/codes-store";
import { parseBody } from "@/lib/embed-server";
import { planewardForViewer, requireViewer } from "@/lib/planeward";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("revoke"),
    reason: z.string().trim().max(200, "Keep the reason short.").optional(),
  }),
  z.object({ action: z.literal("restore") }),
  z.object({ action: z.literal("release") }),
  z.object({
    action: z.literal("assign"),
    memberId: z.string().trim().min(1, "Pick a member.").max(64),
  }),
]);

const codeIdSchema = z.uuid();

function result(outcome: Awaited<ReturnType<typeof applyCodeAction>>) {
  if (!outcome.ok) return jsonError(outcome.status, outcome.error);
  return new Response(null, { status: 204 });
}

/**
 * Staff with `codes.manage`: revoke, restore, release or assign one code.
 * The code must belong to the viewer's installation. An assignee must be an
 * active member, checked with Planeward (their name comes from there too).
 */
async function PATCH(request: Request, codeId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "codes.manage",
  });
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  if (!codeIdSchema.safeParse(codeId).success) {
    return jsonError(404, "Code not found.");
  }
  const body = await parseBody(request, actionSchema);
  if (!body.ok) return body.response;

  let action: CodeAction;
  if (body.data.action === "assign") {
    try {
      const { data: member } = await planewardForViewer(
        viewer
      ).community.members.get(body.data.memberId);
      if (member.status !== "ACTIVE") {
        return jsonError(
          409,
          `${member.displayName}'s membership isn't active.`
        );
      }
      action = {
        type: "assign",
        memberId: member.id,
        memberName: member.displayName,
      };
    } catch (error) {
      if (error instanceof PlanewardApiError) {
        return error.status === 404
          ? jsonError(404, "That member isn't in this community.")
          : jsonError(error.status, error.message);
      }
      throw error;
    }
  } else if (body.data.action === "revoke") {
    action = { type: "revoke", reason: body.data.reason };
  } else {
    action = { type: body.data.action };
  }

  return result(
    await applyCodeAction(viewer.installationId, codeId, action, viewer.sub)
  );
}

/** Staff with `codes.manage`: delete an available code. */
async function DELETE(request: Request, codeId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "codes.manage",
  });
  if (!auth.ok) return auth.response;
  if (!codeIdSchema.safeParse(codeId).success) {
    return jsonError(404, "Code not found.");
  }
  return result(
    await applyCodeAction(
      auth.viewer.installationId,
      codeId,
      { type: "delete" },
      auth.viewer.sub
    )
  );
}

export const Route = createFileRoute("/api/dashboard/codes/$codeId")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.codeId),
      DELETE: ({ request, params }) => DELETE(request, params.codeId),
    },
  },
});
