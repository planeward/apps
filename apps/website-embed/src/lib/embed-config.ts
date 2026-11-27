import { z } from "zod";

import { EMBED_URL_MAX } from "./embed-url";

export const TITLE_MAX = 80;
export const DESCRIPTION_MAX = 240;
export const DEFAULT_LOW_POOL_THRESHOLD = 10;

/** A channel's site settings, as staff submit them. Shared by both forms. */
export const embedConfigSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the site a title.")
    .max(TITLE_MAX, `Keep the title under ${TITLE_MAX} characters.`),
  description: z
    .string()
    .trim()
    .max(
      DESCRIPTION_MAX,
      `Keep the description under ${DESCRIPTION_MAX} characters.`
    )
    .default(""),
  url: z
    .string()
    .trim()
    .min(1, "Enter the site’s URL.")
    .max(EMBED_URL_MAX, `Keep the URL under ${EMBED_URL_MAX} characters.`),
  mode: z.enum(["embed", "launch"]),
  codesEnabled: z.boolean(),
  lowPoolThreshold: z
    .number()
    .int("Use a whole number.")
    .min(0, "Use 0 or more.")
    .max(100_000, "Use a smaller number.")
    .default(DEFAULT_LOW_POOL_THRESHOLD),
});

export type EmbedConfigInput = z.infer<typeof embedConfigSchema>;

/**
 * Iframe attributes for the embedded site: scripts, forms, popups and
 * storage access, but never top navigation, so the site can't navigate the
 * Planeward page away.
 */
export const EMBED_SANDBOX =
  "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-storage-access-by-user-activation";
export const EMBED_ALLOW = "clipboard-write; fullscreen";
