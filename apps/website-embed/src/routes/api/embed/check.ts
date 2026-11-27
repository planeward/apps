import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { checkUrl, parseBody, requireChannel } from "@/lib/embed-server";
import { requireViewer } from "@/lib/planeward";

const checkSchema = z.object({ url: z.string().trim().max(4096) });

/**
 * Check whether a site can be framed, before saving it in place: admins with
 * `embed.configure`. The server fetches the URL (headers only), and every
 * redirect hop is re-validated.
 */
async function POST(request: Request) {
  const auth = await requireViewer(request, {
    role: "admin",
    permission: "embed.configure",
  });
  if (!auth.ok) return auth.response;
  const channel = requireChannel(auth.viewer);
  if (!channel.ok) return channel.response;
  const body = await parseBody(request, checkSchema);
  if (!body.ok) return body.response;

  const checked = await checkUrl(request, body.data.url);
  if (!checked.ok) return checked.response;
  return Response.json({ data: checked.result });
}

export const Route = createFileRoute("/api/embed/check")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
