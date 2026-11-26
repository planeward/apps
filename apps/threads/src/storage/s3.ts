import { createHash } from "node:crypto";

import { AwsClient } from "aws4fetch";

import { storageEnv } from "./env";

/** How long a presigned image link works. */
export const IMAGE_URL_TTL_SECONDS = 60 * 60;

type Storage = { client: AwsClient; bucketUrl: string };

/** Null when the S3_* variables aren't set. */
function storage(): Storage | null {
  const {
    S3_ENDPOINT,
    S3_REGION,
    S3_BUCKET,
    S3_ACCESS_KEY_ID,
    S3_SECRET_ACCESS_KEY,
  } = storageEnv;
  if (
    !S3_ENDPOINT ||
    !S3_BUCKET ||
    !S3_ACCESS_KEY_ID ||
    !S3_SECRET_ACCESS_KEY
  ) {
    return null;
  }
  return {
    // Signs requests only; it holds no connection, so it is safe per call.
    client: new AwsClient({
      accessKeyId: S3_ACCESS_KEY_ID,
      secretAccessKey: S3_SECRET_ACCESS_KEY,
      region: S3_REGION,
      service: "s3",
    }),
    // Path-style URLs work for R2 and RustFS alike.
    bucketUrl: `${S3_ENDPOINT.replace(/\/+$/, "")}/${encodeURIComponent(S3_BUCKET)}`,
  };
}

export function isStorageConfigured(): boolean {
  return storage() !== null;
}

function objectUrl(bucketUrl: string, key: string): string {
  return `${bucketUrl}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

export async function putObject(
  key: string,
  body: ArrayBuffer,
  contentType: string
): Promise<void> {
  const s3 = storage();
  if (!s3) throw new Error("Storage is not configured.");
  const response = await s3.client.fetch(objectUrl(s3.bucketUrl, key), {
    method: "PUT",
    body,
    headers: { "Content-Type": contentType },
  });
  if (!response.ok) {
    throw new Error(
      `S3 PUT failed: ${response.status} ${await response.text()}`
    );
  }
}

const DELETE_BATCH = 1000;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Delete objects with S3 DeleteObjects, up to 1000 keys per request, so a
 * large cleanup stays well inside a Worker's subrequest limit. A missing
 * object counts as deleted. Throws when any key fails, so a caller can retry.
 */
export async function deleteObjects(keys: readonly string[]): Promise<void> {
  const s3 = storage();
  if (!s3 || keys.length === 0) return;
  for (let i = 0; i < keys.length; i += DELETE_BATCH) {
    const batch = keys.slice(i, i + DELETE_BATCH);
    const body = `<?xml version="1.0" encoding="UTF-8"?><Delete><Quiet>true</Quiet>${batch
      .map((key) => `<Object><Key>${escapeXml(key)}</Key></Object>`)
      .join("")}</Delete>`;
    const response = await s3.client.fetch(`${s3.bucketUrl}?delete`, {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/xml",
        // DeleteObjects requires a body checksum.
        "Content-MD5": createHash("md5").update(body).digest("base64"),
      },
    });
    const text = await response.text();
    if (!response.ok || text.includes("<Error>")) {
      throw new Error(
        `S3 DeleteObjects failed: ${response.status} ${text.slice(0, 300)}`
      );
    }
  }
}

/** A GET link that works for `IMAGE_URL_TTL_SECONDS`, or null without storage. */
export async function presignGet(key: string): Promise<string | null> {
  const s3 = storage();
  if (!s3) return null;
  const url = new URL(objectUrl(s3.bucketUrl, key));
  url.searchParams.set("X-Amz-Expires", String(IMAGE_URL_TTL_SECONDS));
  const signed = await s3.client.sign(url.toString(), {
    method: "GET",
    aws: { signQuery: true },
  });
  return signed.url;
}
