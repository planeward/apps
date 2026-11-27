import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

/**
 * YouTube Data API v3 key, for playlist import and sync. Optional, so the app
 * runs without it: single video URLs use oEmbed, which needs no key, and
 * import answers 503 with a note. Server only: never send it to the browser.
 */
export const youtubeEnv = createEnv({
  server: {
    YOUTUBE_API_KEY: z.string().min(1).optional(),
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
  skipValidation: process.env.SKIP_ENV_VALIDATION === "1",
});

export function youtubeApiKey(): string | null {
  return youtubeEnv.YOUTUBE_API_KEY ?? null;
}
