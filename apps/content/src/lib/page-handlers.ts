import { z } from "zod";

import { MAX_IMAGE_BYTES, sniffImageType } from "@repo/rich-text/images";

import { getDb, uploads } from "@/db";
import { isStorageConfigured, presignGet, putObject } from "@/storage/s3";

import { jsonError, parseBody } from "./api";
import type { PageContext } from "./page-access";
import { draftInputSchema, versionInputSchema } from "./page-input";
import {
  discard,
  getDraft,
  getPublished,
  getRevision,
  listRevisions,
  publish,
  restore,
  saveDraft,
  type Outcome,
} from "./page-server";

/*
  The page API's request handling, shared by the experience routes
  (`/api/page/...`, the token's channel) and the dashboard routes
  (`/api/dashboard/channels/$channelId/...`). Each route calls
  `requireViewer` with its permission first and builds the `PageContext`.
*/

function json(data: unknown, status = 200): Response {
  return Response.json(
    { data },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

function respond<T>(outcome: Outcome<T>): Response {
  if (outcome.ok) return json(outcome.data);
  return jsonError(outcome.status, outcome.error, outcome.conflict);
}

const revisionIdSchema = z.uuid();

/** The published page; `status` too when the viewer can edit. */
export async function handleGetPage(
  ctx: PageContext,
  { withStatus }: { withStatus: boolean }
): Promise<Response> {
  const { published, status } = await getPublished(ctx.scope);
  return json(withStatus ? { published, status } : { published });
}

export async function handleGetDraft(ctx: PageContext): Promise<Response> {
  return json(await getDraft(ctx.scope));
}

export async function handleSaveDraft(
  request: Request,
  ctx: PageContext
): Promise<Response> {
  const body = await parseBody(request, draftInputSchema);
  if (!body.ok) return body.response;
  return respond(await saveDraft(ctx.scope, ctx.actor, body.data));
}

export async function handlePublish(
  request: Request,
  ctx: PageContext
): Promise<Response> {
  const body = await parseBody(request, versionInputSchema);
  if (!body.ok) return body.response;
  return respond(await publish(ctx.scope, ctx.actor, body.data.baseVersion));
}

export async function handleDiscard(
  request: Request,
  ctx: PageContext
): Promise<Response> {
  const body = await parseBody(request, versionInputSchema);
  if (!body.ok) return body.response;
  return respond(await discard(ctx.scope, ctx.actor, body.data.baseVersion));
}

export async function handleListRevisions(ctx: PageContext): Promise<Response> {
  return json(await listRevisions(ctx.scope));
}

export async function handleGetRevision(
  ctx: PageContext,
  id: string
): Promise<Response> {
  const parsed = revisionIdSchema.safeParse(id);
  if (!parsed.success) return jsonError(404, "Version not found.");
  return respond(await getRevision(ctx.scope, parsed.data));
}

export async function handleRestore(
  request: Request,
  ctx: PageContext,
  id: string
): Promise<Response> {
  const parsed = revisionIdSchema.safeParse(id);
  if (!parsed.success) return jsonError(404, "Version not found.");
  const body = await parseBody(request, versionInputSchema);
  if (!body.ok) return body.response;
  return respond(
    await restore(ctx.scope, ctx.actor, parsed.data, body.data.baseVersion)
  );
}

/**
 * Upload one image (the raw file as the request body) to the page. The type
 * comes from the file's bytes; only PNG, JPEG, GIF and WebP up to 5 MB are
 * accepted. It counts as attached once a draft save uses it; one that never
 * is gets collected after a day.
 */
export async function handleUpload(
  request: Request,
  ctx: PageContext
): Promise<Response> {
  if (!isStorageConfigured()) {
    return jsonError(503, "Image uploads aren't set up for this app.");
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_IMAGE_BYTES) {
    return jsonError(413, "Images can be up to 5 MB.");
  }
  const body = await request.arrayBuffer();
  if (body.byteLength === 0) return jsonError(400, "The file is empty.");
  if (body.byteLength > MAX_IMAGE_BYTES) {
    return jsonError(413, "Images can be up to 5 MB.");
  }
  const type = sniffImageType(
    new Uint8Array(body, 0, Math.min(16, body.byteLength))
  );
  if (!type) {
    return jsonError(415, "Upload a PNG, JPEG, GIF or WebP image.");
  }

  const { installationId, channelId } = ctx.scope;
  const id = crypto.randomUUID();
  // Scoped by the claims; the id makes the key unguessable.
  const objectKey = `${installationId}/${channelId}/${id}.${type.extension}`;
  await putObject(objectKey, body, type.contentType);

  await getDb().insert(uploads).values({
    id,
    installationId,
    channelId,
    uploaderId: ctx.actor.id,
    objectKey,
    contentType: type.contentType,
    size: body.byteLength,
  });

  return json({ id, url: await presignGet(objectKey) }, 201);
}
