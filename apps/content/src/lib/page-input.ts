import { z } from "zod";

import {
  applyMentionNames,
  parseRichContent,
  type RichContent,
} from "@repo/rich-text/content";

/** Limits for one channel's page. */
export const MAX_PAGE_BYTES = 256 * 1024;
export const MAX_PAGE_BLOCKS = 2000;
export const MAX_PAGE_IMAGES = 50;
export const MAX_TITLE_LENGTH = 120;

const baseVersion = z
  .number({ error: "Missing the draft version." })
  .int()
  .min(0);

/** `PUT .../draft`. The title may be empty while drafting. */
export const draftInputSchema = z.object({
  title: z
    .string()
    .trim()
    .max(
      MAX_TITLE_LENGTH,
      `Keep the title under ${MAX_TITLE_LENGTH} characters.`
    ),
  content: z.unknown(),
  baseVersion,
});

/** Publish, discard and restore act on the draft version the editor saw. */
export const versionInputSchema = z.object({ baseVersion });

/** A published page needs a title of 1–120 characters. */
export const publishedTitleSchema = z
  .string()
  .trim()
  .min(1, "Give the page a title before publishing.")
  .max(
    MAX_TITLE_LENGTH,
    `Keep the title under ${MAX_TITLE_LENGTH} characters.`
  );

export type ParsedPageContent =
  | { ok: true; content: RichContent; text: string; imageIds: string[] }
  | { ok: false; error: string };

/**
 * Validate a draft's Plate value. Mentions aren't part of a page, so any that
 * arrive become plain text. `allowEmpty` is for drafts; publishing needs text
 * or an image.
 */
export function parsePageContent(
  input: unknown,
  { allowEmpty }: { allowEmpty: boolean }
): ParsedPageContent {
  const parsed = parseRichContent(input, {
    maxBytes: MAX_PAGE_BYTES,
    maxBlocks: MAX_PAGE_BLOCKS,
    subject: "page",
    allowEmpty,
  });
  if (!parsed.ok) return parsed;
  if (parsed.imageIds.length > MAX_PAGE_IMAGES) {
    return {
      ok: false,
      error: `A page can have up to ${MAX_PAGE_IMAGES} images.`,
    };
  }
  return {
    ok: true,
    content: applyMentionNames(parsed.content, new Map()),
    text: parsed.text,
    imageIds: parsed.imageIds,
  };
}
