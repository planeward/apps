import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import type { Viewer } from "@repo/planeward/server";

import {
  getDb,
  seriesCompletions,
  seriesSections,
  seriesViewers,
  videoProgress,
  videos,
  type VideoProgress,
} from "@/db";

import { jsonError } from "./api";
import { playbackOrder } from "./ordering";
import { planewardForViewer } from "./planeward";
import {
  applyProgressReport,
  isSeriesComplete,
  isUnlocked,
  seriesProgress,
} from "./progress";
import {
  recordSeriesCompletion,
  type CompletionKey,
  type CompletionStore,
} from "./series-badge";
import { findSeries } from "./series-server";
import type { ProgressJson, ProgressResult } from "./types";
import { uuidSchema, viewerKind, type SeriesTarget } from "./youtube-server";

/** The viewer's identity in progress tables, from verified claims only. */
export function viewerKey(viewer: Viewer, target: SeriesTarget): CompletionKey {
  return {
    ...target,
    viewerKind: viewerKind(viewer),
    viewerId: viewer.sub,
  };
}

const ofViewer = (
  table: typeof videoProgress | typeof seriesCompletions | typeof seriesViewers,
  key: CompletionKey
) =>
  and(
    eq(table.installationId, key.installationId),
    eq(table.channelId, key.channelId),
    eq(table.viewerKind, key.viewerKind),
    eq(table.viewerId, key.viewerId)
  );

export function progressJson(
  row: Pick<
    VideoProgress,
    | "videoId"
    | "positionSeconds"
    | "maxWatchedSeconds"
    | "durationSeconds"
    | "watchedAt"
  >
): ProgressJson {
  return {
    videoId: row.videoId,
    positionSeconds: row.positionSeconds,
    maxWatchedSeconds: row.maxWatchedSeconds,
    durationSeconds: row.durationSeconds,
    watchedAt: row.watchedAt?.toISOString() ?? null,
  };
}

/** The viewer's own progress rows and completion for a series. */
export async function loadViewerProgress(key: CompletionKey): Promise<{
  progress: ProgressJson[];
  completedAt: string | null;
}> {
  const db = getDb();
  const [rows, [completion]] = await Promise.all([
    db.select().from(videoProgress).where(ofViewer(videoProgress, key)),
    db
      .select({ completedAt: seriesCompletions.completedAt })
      .from(seriesCompletions)
      .where(ofViewer(seriesCompletions, key))
      .limit(1),
  ]);
  return {
    progress: rows.map(progressJson),
    completedAt: completion?.completedAt.toISOString() ?? null,
  };
}

/** `CompletionStore` backed by `series_completions`. */
const completionStore: CompletionStore = {
  async claimCompletion(key) {
    const inserted = await getDb()
      .insert(seriesCompletions)
      .values(key)
      .onConflictDoNothing()
      .returning({ viewerId: seriesCompletions.viewerId });
    return inserted.length > 0;
  },
  async releaseCompletion(key) {
    await getDb()
      .delete(seriesCompletions)
      .where(ofViewer(seriesCompletions, key));
  },
  async markBadgeAwarded(key) {
    await getDb()
      .update(seriesCompletions)
      .set({ badgeAwardedAt: new Date() })
      .where(ofViewer(seriesCompletions, key));
  },
};

export const progressReportSchema = z.object({
  position: z
    .number()
    .min(0)
    .max(86_400 * 7),
  duration: z
    .number()
    .min(0)
    .max(86_400 * 7),
  ended: z.boolean().optional(),
  markWatched: z.boolean().optional(),
});

/**
 * Save a progress report from the viewer's player and, when it finishes the
 * series, record the completion (and badge). Self-reported by the browser:
 * fine for a course feel, not proof of watching. Respects the sequential
 * lock, so a locked video can't be marked watched.
 */
export async function reportProgress(
  viewer: Viewer,
  target: SeriesTarget,
  videoId: string,
  report: z.infer<typeof progressReportSchema>
): Promise<Response> {
  if (!uuidSchema.safeParse(videoId).success) {
    return jsonError(400, "Invalid video id.");
  }
  const db = getDb();
  const key = viewerKey(viewer, target);
  const seriesRow = await findSeries(target);
  if (!seriesRow) return jsonError(404, "Video not found.");

  const [sections, active, watchedRows, [previous]] = await Promise.all([
    db
      .select({ id: seriesSections.id, sortOrder: seriesSections.sortOrder })
      .from(seriesSections)
      .where(
        and(
          eq(seriesSections.installationId, target.installationId),
          eq(seriesSections.channelId, target.channelId)
        )
      ),
    db
      .select({
        id: videos.id,
        sectionId: videos.sectionId,
        sortOrder: videos.sortOrder,
      })
      .from(videos)
      .where(
        and(
          eq(videos.installationId, target.installationId),
          eq(videos.channelId, target.channelId),
          isNull(videos.removedFromPlaylistAt)
        )
      )
      .orderBy(asc(videos.sortOrder)),
    db
      .select({ videoId: videoProgress.videoId })
      .from(videoProgress)
      .where(
        and(ofViewer(videoProgress, key), isNotNull(videoProgress.watchedAt))
      ),
    db
      .select()
      .from(videoProgress)
      .where(
        and(ofViewer(videoProgress, key), eq(videoProgress.videoId, videoId))
      )
      .limit(1),
  ]);

  const order = playbackOrder(sections, active).map((video) => video.id);
  if (!order.includes(videoId)) return jsonError(404, "Video not found.");
  const watched = new Set(watchedRows.map((row) => row.videoId));
  if (!isUnlocked(order, watched, videoId, seriesRow.sequential)) {
    return jsonError(403, "Watch the previous video first.");
  }

  const now = new Date();
  const next = applyProgressReport(previous ?? null, report, now);
  // GREATEST/COALESCE keep max_watched growing and watched_at set even when
  // two reports race.
  const [saved] = await db
    .insert(videoProgress)
    .values({ ...key, videoId, ...next, updatedAt: now })
    .onConflictDoUpdate({
      target: [
        videoProgress.installationId,
        videoProgress.channelId,
        videoProgress.viewerKind,
        videoProgress.viewerId,
        videoProgress.videoId,
      ],
      set: {
        positionSeconds: next.positionSeconds,
        durationSeconds: next.durationSeconds,
        maxWatchedSeconds: sql`greatest(${videoProgress.maxWatchedSeconds}, ${next.maxWatchedSeconds})`,
        watchedAt: sql`coalesce(${videoProgress.watchedAt}, ${next.watchedAt?.toISOString() ?? null}::timestamptz)`,
        updatedAt: now,
      },
    })
    .returning();

  // Name snapshot from the verified token, for the dashboard's members table.
  await db
    .insert(seriesViewers)
    .values({ ...key, name: viewer.name, lastActiveAt: now })
    .onConflictDoUpdate({
      target: [
        seriesViewers.installationId,
        seriesViewers.channelId,
        seriesViewers.viewerKind,
        seriesViewers.viewerId,
      ],
      set: { name: viewer.name, lastActiveAt: now },
    });

  if (saved!.watchedAt) watched.add(videoId);
  const states = order.map((id) => ({ id, removed: false }));
  const complete = isSeriesComplete(states, watched);
  let justCompleted = false;
  if (complete) {
    try {
      ({ justCompleted } = await recordSeriesCompletion(
        {
          key,
          seriesTitle: seriesRow.title,
          awardBadge: seriesRow.completionBadge,
        },
        { store: completionStore, planeward: () => planewardForViewer(viewer) }
      ));
    } catch (error) {
      // The claim was released; the next report retries the award.
      console.error("[youtube] completion award failed", error);
    }
  }

  const counts = seriesProgress(states, watched);
  const result: ProgressResult = {
    progress: progressJson(saved!),
    watched: counts.watched,
    total: counts.total,
    complete,
    justCompleted,
  };
  return Response.json(
    { data: result },
    { headers: { "Cache-Control": "no-store" } }
  );
}
