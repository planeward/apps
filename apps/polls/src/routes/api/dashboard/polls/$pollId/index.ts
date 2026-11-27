import { createFileRoute } from "@tanstack/react-router";

import { requireViewer } from "@/lib/planeward";
import {
  dashboardViewer,
  deletePoll,
  notFound,
  parseBody,
  pollPatchSchema,
  pollViews,
  updatePoll,
  uuidSchema,
} from "@/lib/polls-server";

/** Staff with `dashboard.manage`: close, reopen, re-time or pin any poll. */
async function PATCH(request: Request, pollId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "dashboard.manage",
  });
  if (!auth.ok) return auth.response;
  const id = uuidSchema.safeParse(pollId);
  if (!id.success) return notFound();
  const body = await parseBody(request, pollPatchSchema);
  if (!body.ok) return body.response;

  const result = await updatePoll(
    { installationId: auth.viewer.installationId },
    id.data,
    body.data,
    () => null
  );
  if (!result.ok) return result.response;
  const [data] = await pollViews([result.poll], null, () =>
    dashboardViewer(true)
  );
  return Response.json({ data });
}

/** Staff with `dashboard.manage`: delete any poll in the installation. */
async function DELETE(request: Request, pollId: string) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "dashboard.manage",
  });
  if (!auth.ok) return auth.response;
  const id = uuidSchema.safeParse(pollId);
  if (!id.success) return notFound();
  return deletePoll(
    { installationId: auth.viewer.installationId },
    id.data,
    () => null
  );
}

export const Route = createFileRoute("/api/dashboard/polls/$pollId/")({
  server: {
    handlers: {
      PATCH: ({ request, params }) => PATCH(request, params.pollId),
      DELETE: ({ request, params }) => DELETE(request, params.pollId),
    },
  },
});
