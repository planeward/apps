import { createFileRoute } from "@tanstack/react-router";

import { MAX_IMAGE_BYTES, sniffImageType } from "@repo/rich-text/images";

import { getDb, uploads } from "@/db";
import { jsonError } from "@/lib/api";
import { requireViewer } from "@/lib/planeward";
import { hasPermission, requireChannel } from "@/lib/threads-server";
import { isStorageConfigured, presignGet, putObject } from "@/storage/s3";

/**
 * Upload one image (the raw file as the request body). Needs
 * `threads.create` or `comments.create`. The type comes from the file's
 * bytes; only PNG, JPEG, GIF and WebP up to 5 MB are accepted. The image
 * stays unattached until a thread or comment that uses it is saved.
 */
async function POST(request: Request) {
  const auth = await requireViewer(request);
  if (!auth.ok) return auth.response;
  const { viewer } = auth;
  if (
    !hasPermission(viewer, "threads.create") &&
    !hasPermission(viewer, "comments.create")
  ) {
    return jsonError(403, "You can't upload images here.");
  }
  const channel = requireChannel(viewer);
  if (!channel.ok) return channel.response;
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

  const id = crypto.randomUUID();
  // Scoped by the claims; the id makes the key unguessable.
  const objectKey = `${viewer.installationId}/${channel.channelId}/${id}.${type.extension}`;
  await putObject(objectKey, body, type.contentType);

  await getDb().insert(uploads).values({
    id,
    installationId: viewer.installationId,
    channelId: channel.channelId,
    uploaderId: viewer.sub,
    objectKey,
    contentType: type.contentType,
    size: body.byteLength,
  });

  return Response.json(
    { data: { id, url: await presignGet(objectKey) } },
    { status: 201 }
  );
}

export const Route = createFileRoute("/api/uploads")({
  server: { handlers: { POST: ({ request }) => POST(request) } },
});
