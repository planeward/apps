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

/** Delete objects; a missing object counts as deleted. Failures are logged. */
export async function deleteObjects(keys: readonly string[]): Promise<void> {
  const s3 = storage();
  if (!s3 || keys.length === 0) return;
  const results = await Promise.allSettled(
    keys.map(async (key) => {
      const response = await s3.client.fetch(objectUrl(s3.bucketUrl, key), {
        method: "DELETE",
      });
      if (!response.ok && response.status !== 404) {
        throw new Error(`S3 DELETE ${key} failed: ${response.status}`);
      }
    })
  );
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("[threads] image cleanup failed", result.reason);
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
