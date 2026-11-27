import { createFileRoute } from "@tanstack/react-router";

import { listChannels } from "@/lib/channels";
import { requireViewer } from "@/lib/planeward";

/** Staff only: the installation's channels and their page status. */
async function GET(request: Request) {
  const auth = await requireViewer(request, { role: "admin" });
  if (!auth.ok) return auth.response;
  return Response.json(
    { data: await listChannels(auth.viewer.installationId) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export const Route = createFileRoute("/api/dashboard/channels/")({
  server: { handlers: { GET: ({ request }) => GET(request) } },
});
