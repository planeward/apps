import type { z } from "zod";

/** JSON error response used by the route handlers. */
export function jsonError(status: number, error: string): Response {
  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

/** Read `{ error }` from a failed response, falling back to the status text. */
export async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === "string") return body.error;
  } catch {
    // Not JSON.
  }
  return `${response.status} ${response.statusText}`.trim();
}

/** Parse a JSON body, or a 400 with the first validation message. */
export async function parseBody<T>(
  request: Request,
  schema: z.ZodType<T>
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    return {
      ok: false,
      response: jsonError(
        400,
        `${path}${issue?.message ?? "Invalid request."}`
      ),
    };
  }
  return { ok: true, data: parsed.data };
}
