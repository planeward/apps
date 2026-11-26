import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/**
 * S3-compatible storage for image uploads: RustFS locally (compose.yml), any
 * S3 API in production (Cloudflare R2 included). Optional, so the app runs
 * without it; uploads then answer 503.
 */
export const storageEnv = createEnv({
  server: {
    S3_ENDPOINT: z.url().optional(),
    S3_REGION: z.string().min(1).default("auto"),
    S3_BUCKET: z.string().min(1).optional(),
    S3_ACCESS_KEY_ID: z.string().min(1).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
  skipValidation: process.env.SKIP_ENV_VALIDATION === "1",
});
