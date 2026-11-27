import { and, asc, count, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import {
  appChannels,
  getDb,
  series,
  seriesCompletions,
  seriesSections,
  seriesViewers,
  videoProgress,
  videos,
} from "@/db";

import { playbackOrder } from "./ordering";
import type { ChannelJson, ProgressReportJson } from "./types";
import type { SeriesTarget } from "./youtube-server";

export const MEMBERS_PAGE_SIZE = 50;

/** The installation's app channels, with their series at a glance. */
export async function listChannels(
  installationId: string
): Promise<ChannelJson[]> {
  const videoCounts = getDb()
    .select({
      channelId: videos.channelId,
      videoCount: count().as("video_count"),
    })
    .from(videos)
    .where(
      and(
        eq(videos.installationId, installationId),
        isNull(videos.removedFromPlaylistAt)
      )
    )
    .groupBy(videos.channelId)
    .as("video_counts");

  const rows = await getDb()
    .select({
      channelId: appChannels.channelId,
      name: appChannels.name,
      seriesTitle: series.title,
      videoCount: sql<number>`coalesce(${videoCounts.videoCount}, 0)::int`,
    })
    .from(appChannels)
    .leftJoin(
      series,
      and(
        eq(series.installationId, appChannels.installationId),
        eq(series.channelId, appChannels.channelId)
      )
    )
    .leftJoin(videoCounts, eq(videoCounts.channelId, appChannels.channelId))
    .where(eq(appChannels.installationId, installationId))
    .orderBy(asc(appChannels.addedAt));
  return rows;
}

/**
 * The drop-off funnel (who started and who watched each video, in playback
 * order) and one page of viewers with their watched count and completion.
 * Names are the snapshots taken from viewer tokens.
 */
export async function progressReport(
  target: SeriesTarget,
  page: number
): Promise<ProgressReportJson> {
  const db = getDb();
  const scope = <
    T extends
      | typeof videos
      | typeof seriesSections
      | typeof videoProgress
      | typeof seriesViewers,
  >(
    table: T
  ) =>
    and(
      eq(table.installationId, target.installationId),
      eq(table.channelId, target.channelId)
    );

  const [sections, active, perVideo, [viewerTotal]] = await Promise.all([
    db
      .select({ id: seriesSections.id, sortOrder: seriesSections.sortOrder })
      .from(seriesSections)
      .where(scope(seriesSections)),
    db
      .select({
        id: videos.id,
        title: videos.title,
        sectionId: videos.sectionId,
        sortOrder: videos.sortOrder,
      })
      .from(videos)
      .where(and(scope(videos), isNull(videos.removedFromPlaylistAt))),
    db
      .select({
        videoId: videoProgress.videoId,
        started: count(),
        watched: count(videoProgress.watchedAt),
      })
      .from(videoProgress)
      .where(scope(videoProgress))
      .groupBy(videoProgress.videoId),
    db
      .select({ value: count() })
      .from(seriesViewers)
      .where(scope(seriesViewers)),
  ]);

  const counts = new Map(perVideo.map((row) => [row.videoId, row]));
  const funnel = playbackOrder(sections, active).map((video) => ({
    videoId: video.id,
    title: video.title,
    started: counts.get(video.id)?.started ?? 0,
    watched: counts.get(video.id)?.watched ?? 0,
  }));

  const watchedCount = db
    .select({
      viewerKind: videoProgress.viewerKind,
      viewerId: videoProgress.viewerId,
      watched: count().as("watched"),
    })
    .from(videoProgress)
    .innerJoin(videos, eq(videos.id, videoProgress.videoId))
    .where(
      and(
        scope(videoProgress),
        isNotNull(videoProgress.watchedAt),
        isNull(videos.removedFromPlaylistAt)
      )
    )
    .groupBy(videoProgress.viewerKind, videoProgress.viewerId)
    .as("watched_count");

  const members = await db
    .select({
      viewerKind: seriesViewers.viewerKind,
      viewerId: seriesViewers.viewerId,
      name: seriesViewers.name,
      lastActiveAt: seriesViewers.lastActiveAt,
      watched: sql<number>`coalesce(${watchedCount.watched}, 0)::int`,
      completedAt: seriesCompletions.completedAt,
    })
    .from(seriesViewers)
    .leftJoin(
      watchedCount,
      and(
        eq(watchedCount.viewerKind, seriesViewers.viewerKind),
        eq(watchedCount.viewerId, seriesViewers.viewerId)
      )
    )
    .leftJoin(
      seriesCompletions,
      and(
        eq(seriesCompletions.installationId, seriesViewers.installationId),
        eq(seriesCompletions.channelId, seriesViewers.channelId),
        eq(seriesCompletions.viewerKind, seriesViewers.viewerKind),
        eq(seriesCompletions.viewerId, seriesViewers.viewerId)
      )
    )
    .where(scope(seriesViewers))
    .orderBy(desc(seriesViewers.lastActiveAt), asc(seriesViewers.viewerId))
    .limit(MEMBERS_PAGE_SIZE)
    .offset(page * MEMBERS_PAGE_SIZE);

  return {
    total: funnel.length,
    funnel,
    members: members.map((row) => ({
      ...row,
      lastActiveAt: row.lastActiveAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    })),
    memberCount: viewerTotal?.value ?? 0,
    page,
    pageSize: MEMBERS_PAGE_SIZE,
  };
}
