/**
 * Pure rules for a channel's page: its status, optimistic concurrency,
 * revision numbering and pruning, and image garbage collection.
 */

export type PageStatus = "empty" | "draft-only" | "published" | "changes";

/** Revisions kept per page; older ones are pruned at publish. */
export const KEEP_REVISIONS = 50;

/** How long an image nobody has saved into a draft is kept. */
export const UNATTACHED_TTL_MS = 24 * 60 * 60 * 1000;

export function pageStatus(
  page: {
    hasDraft: boolean;
    publishedRevisionId: string | null;
    draftVersion: number;
    publishedVersion: number | null;
  } | null
): PageStatus {
  if (!page) return "empty";
  if (!page.publishedRevisionId) return page.hasDraft ? "draft-only" : "empty";
  return page.draftVersion === page.publishedVersion ? "published" : "changes";
}

/** A write must be based on the draft's current version. */
export function checkBaseVersion(
  currentVersion: number,
  baseVersion: number
): { ok: true } | { ok: false; currentVersion: number } {
  return currentVersion === baseVersion
    ? { ok: true }
    : { ok: false, currentVersion };
}

export function nextRevisionNumber(latest: number | null | undefined): number {
  return (latest ?? 0) + 1;
}

/**
 * Revision numbers to delete so only the newest `keep` remain. `protect` (the
 * published revision) is never pruned.
 */
export function revisionsToPrune(
  numbers: readonly number[],
  { keep = KEEP_REVISIONS, protect }: { keep?: number; protect?: number } = {}
): number[] {
  return [...numbers]
    .sort((a, b) => b - a)
    .slice(keep)
    .filter((number) => number !== protect);
}

export type CollectableUpload = {
  id: string;
  attachedAt: Date | null;
  createdAt: Date;
};

/**
 * Upload ids to delete: attached images that neither the draft nor any kept
 * revision uses, and never-attached images older than `ttlMs` (an editor's
 * fresh upload waits for the next autosave).
 */
export function uploadsToCollect(
  uploads: readonly CollectableUpload[],
  referenced: ReadonlySet<string>,
  now: Date,
  ttlMs = UNATTACHED_TTL_MS
): string[] {
  return uploads
    .filter((upload) => {
      if (referenced.has(upload.id)) return false;
      if (upload.attachedAt) return true;
      return now.getTime() - upload.createdAt.getTime() > ttlMs;
    })
    .map((upload) => upload.id);
}
