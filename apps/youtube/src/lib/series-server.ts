import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import {
  appChannels,
  getDb,
  series,
  seriesSections,
  videos,
  type Series,
} from "@/db";
import { fetchPlaylistVideos, YouTubeApiError } from "@/youtube/data-api";
import { youtubeApiKey } from "@/youtube/env";
import { fetchVideoDetails } from "@/youtube/oembed";

import { jsonError } from "./api";
import { appendPosition, planReorder } from "./ordering";
import { planPlaylistMerge, type IncomingVideo } from "./playlist-merge";
import type { EditorData, SeriesJson } from "./types";
import { parseBody, uuidSchema, type SeriesTarget } from "./youtube-server";
import { parseVideoLines, parseYouTubeUrl } from "./youtube-url";

export const MAX_SERIES_VIDEOS = 500;
/** One oEmbed request per URL; keeps a request well under Workers' subrequest limit. */
export const MAX_URLS_PER_ADD = 25;

export const IMPORT_NEEDS_KEY =
  "Playlist import and sync need a YouTube Data API key (YOUTUBE_API_KEY). Single video URLs still work.";

const DEFAULT_TITLE = "Videos";

const inSeries = (
  table: typeof series | typeof seriesSections | typeof videos,
  target: SeriesTarget
) =>
  and(
    eq(table.installationId, target.installationId),
    eq(table.channelId, target.channelId)
  );

function seriesJson(row: Series | null, fallbackTitle: string): SeriesJson {
  return row
    ? {
        exists: true,
        title: row.title,
        description: row.description,
        source: row.source,
        playlistId: row.playlistId,
        sequential: row.sequential,
        completionBadge: row.completionBadge,
        syncedAt: row.syncedAt?.toISOString() ?? null,
      }
    : {
        exists: false,
        title: fallbackTitle,
        description: "",
        source: "manual",
        playlistId: null,
        sequential: false,
        completionBadge: true,
        syncedAt: null,
      };
}

async function channelName(target: SeriesTarget): Promise<string> {
  const [channel] = await getDb()
    .select({ name: appChannels.name })
    .from(appChannels)
    .where(
      and(
        eq(appChannels.installationId, target.installationId),
        eq(appChannels.channelId, target.channelId)
      )
    )
    .limit(1);
  return channel?.name?.trim() || DEFAULT_TITLE;
}

export async function findSeries(target: SeriesTarget): Promise<Series | null> {
  const [row] = await getDb()
    .select()
    .from(series)
    .where(inSeries(series, target))
    .limit(1);
  return row ?? null;
}

/**
 * The series, its sections and videos. Members don't see videos flagged as
 * removed from the playlist; editors do, with the flag.
 */
export async function loadEditorData(
  target: SeriesTarget,
  { editor }: { editor: boolean }
): Promise<EditorData> {
  const db = getDb();
  const [row, sections, rows] = await Promise.all([
    findSeries(target),
    db
      .select({
        id: seriesSections.id,
        title: seriesSections.title,
        sortOrder: seriesSections.sortOrder,
      })
      .from(seriesSections)
      .where(inSeries(seriesSections, target))
      .orderBy(asc(seriesSections.sortOrder)),
    db
      .select({
        id: videos.id,
        sectionId: videos.sectionId,
        youtubeId: videos.youtubeId,
        title: videos.title,
        thumbnailUrl: videos.thumbnailUrl,
        durationSeconds: videos.durationSeconds,
        notes: videos.notes,
        sortOrder: videos.sortOrder,
        removedFromPlaylistAt: videos.removedFromPlaylistAt,
      })
      .from(videos)
      .where(
        and(
          inSeries(videos, target),
          editor ? undefined : isNull(videos.removedFromPlaylistAt)
        )
      )
      .orderBy(asc(videos.sortOrder)),
  ]);
  return {
    series: seriesJson(row, row ? "" : await channelName(target)),
    sections,
    videos: rows.map((video) => ({
      ...video,
      removedFromPlaylistAt: video.removedFromPlaylistAt?.toISOString() ?? null,
    })),
    importAvailable: editor && youtubeApiKey() !== null,
  };
}

/** Create the series with defaults if the channel has none yet. */
async function ensureSeries(target: SeriesTarget): Promise<void> {
  await getDb()
    .insert(series)
    .values({ ...target, title: await channelName(target) })
    .onConflictDoNothing();
}

async function editorResponse(
  target: SeriesTarget,
  extra: Record<string, unknown> = {},
  status = 200
): Promise<Response> {
  return Response.json(
    { data: await loadEditorData(target, { editor: true }), ...extra },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

/** Add videos at the end of the series, skipping ones already in it. */
async function insertVideos(
  target: SeriesTarget,
  incoming: readonly IncomingVideo[]
): Promise<number> {
  if (incoming.length === 0) return 0;
  const db = getDb();
  const [sections, existing] = await Promise.all([
    db
      .select({ id: seriesSections.id, sortOrder: seriesSections.sortOrder })
      .from(seriesSections)
      .where(inSeries(seriesSections, target)),
    db
      .select({
        id: videos.id,
        sectionId: videos.sectionId,
        sortOrder: videos.sortOrder,
      })
      .from(videos)
      .where(inSeries(videos, target)),
  ]);
  const start = appendPosition(sections, existing);
  const inserted = await db
    .insert(videos)
    .values(
      incoming.map((video, index) => ({
        ...target,
        sectionId: start.sectionId,
        youtubeId: video.youtubeId,
        title: video.title,
        thumbnailUrl: video.thumbnailUrl,
        durationSeconds: video.durationSeconds,
        sortOrder: start.sortOrder + index,
      }))
    )
    .onConflictDoNothing()
    .returning({ id: videos.id });
  return inserted.length;
}

async function videoCount(target: SeriesTarget): Promise<number> {
  const [row] = await getDb()
    .select({ value: count() })
    .from(videos)
    .where(inSeries(videos, target));
  return row?.value ?? 0;
}

const seriesSettingsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the series a title.")
    .max(120, "Keep the title under 120 characters."),
  description: z
    .string()
    .trim()
    .max(1000, "Keep the description under 1,000 characters."),
  sequential: z.boolean(),
  completionBadge: z.boolean(),
});

const addVideosSchema = z.object({
  urls: z.string().max(20_000, "That's too much text."),
});

const videoPatchSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Give the video a title.")
      .max(200, "Keep the title under 200 characters.")
      .optional(),
    notes: z
      .string()
      .trim()
      .max(2000, "Keep notes under 2,000 characters.")
      .optional(),
  })
  .refine(
    (value) => value.title !== undefined || value.notes !== undefined,
    "Nothing to change."
  );

const importSchema = z.object({ url: z.string().trim().max(500) });

const reorderSchema = z.object({
  items: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({
          kind: z.literal("section"),
          id: z.uuid().optional(),
          title: z
            .string()
            .trim()
            .min(1, "Give each section a title.")
            .max(120, "Keep section titles under 120 characters."),
        }),
        z.object({ kind: z.literal("video"), id: z.uuid() }),
      ])
    )
    .max(MAX_SERIES_VIDEOS + 100),
});

async function applyPlaylist(
  target: SeriesTarget,
  playlistId: string,
  { flagMissing }: { flagMissing: boolean }
): Promise<Response> {
  const key = youtubeApiKey();
  if (!key) return jsonError(503, IMPORT_NEEDS_KEY);

  let playlist: IncomingVideo[];
  try {
    playlist = await fetchPlaylistVideos(playlistId, key);
  } catch (error) {
    if (error instanceof YouTubeApiError) {
      console.warn(`[youtube] playlist ${playlistId}: ${error.message}`);
      return jsonError(502, error.message);
    }
    throw error;
  }
  if (playlist.length === 0) {
    return jsonError(422, "That playlist has no public or unlisted videos.");
  }

  await ensureSeries(target);
  const db = getDb();
  const existing = await db
    .select({
      id: videos.id,
      youtubeId: videos.youtubeId,
      durationSeconds: videos.durationSeconds,
      removedFromPlaylistAt: videos.removedFromPlaylistAt,
    })
    .from(videos)
    .where(inSeries(videos, target));
  const plan = planPlaylistMerge(
    existing.map((video) => ({
      ...video,
      removed: video.removedFromPlaylistAt !== null,
    })),
    playlist,
    { flagMissing, room: Math.max(0, MAX_SERIES_VIDEOS - existing.length) }
  );

  const now = new Date();
  const scoped = (ids: string[]) =>
    and(inSeries(videos, target), inArray(videos.id, ids));
  if (plan.restore.length > 0) {
    await db
      .update(videos)
      .set({ removedFromPlaylistAt: null })
      .where(scoped(plan.restore));
  }
  if (plan.flag.length > 0) {
    await db
      .update(videos)
      .set({ removedFromPlaylistAt: now })
      .where(scoped(plan.flag));
  }
  for (const { id, durationSeconds } of plan.durations) {
    await db
      .update(videos)
      .set({ durationSeconds })
      .where(scoped([id]));
  }
  const added = await insertVideos(target, plan.add);
  await db
    .update(series)
    .set({ source: "playlist", playlistId, syncedAt: now, updatedAt: now })
    .where(inSeries(series, target));

  return editorResponse(target, {
    result: {
      added,
      flagged: plan.flag.length,
      restored: plan.restore.length,
      inPlaylist: playlist.length,
    },
  });
}

/**
 * The series editor's operations, shared by the dashboard
 * (`/api/dashboard/channels/$channelId/series…`, `videos.manage`) and the
 * in-place editor (`/api/series…`, `series.edit` plus role admin). Each
 * route authorizes the viewer and resolves the target before calling these.
 */
export const seriesEditor = {
  get(target: SeriesTarget) {
    return editorResponse(target);
  },

  async update(request: Request, target: SeriesTarget) {
    const body = await parseBody(request, seriesSettingsSchema);
    if (!body.ok) return body.response;
    const values = { ...body.data, updatedAt: new Date() };
    await getDb()
      .insert(series)
      .values({ ...target, ...values })
      .onConflictDoUpdate({
        target: [series.installationId, series.channelId],
        set: values,
      });
    return editorResponse(target);
  },

  async addVideos(request: Request, target: SeriesTarget) {
    const body = await parseBody(request, addVideosSchema);
    if (!body.ok) return body.response;
    const { videoIds, invalid } = parseVideoLines(body.data.urls);
    if (videoIds.length === 0) {
      return jsonError(
        400,
        invalid.length > 0
          ? "Those don't look like YouTube video links."
          : "Paste at least one video link."
      );
    }
    if (videoIds.length > MAX_URLS_PER_ADD) {
      return jsonError(400, `Add up to ${MAX_URLS_PER_ADD} videos at a time.`);
    }

    const db = getDb();
    const present = await db
      .select({ youtubeId: videos.youtubeId })
      .from(videos)
      .where(
        and(inSeries(videos, target), inArray(videos.youtubeId, videoIds))
      );
    const known = new Set(present.map((row) => row.youtubeId));
    const fresh = videoIds.filter((id) => !known.has(id));
    const room = MAX_SERIES_VIDEOS - (await videoCount(target));
    if (fresh.length > room) {
      return jsonError(
        400,
        `A series holds up to ${MAX_SERIES_VIDEOS} videos.`
      );
    }

    // oEmbed gets only the public watch URL of each video.
    const details = await Promise.all(fresh.map((id) => fetchVideoDetails(id)));
    const found = details.flatMap((result) =>
      result.ok ? [result.video] : []
    );
    const notFound = details.flatMap((result) =>
      result.ok ? [] : [result.youtubeId]
    );

    await ensureSeries(target);
    const added = await insertVideos(
      target,
      found.map((video) => ({ ...video, durationSeconds: null }))
    );
    return editorResponse(
      target,
      {
        result: {
          added,
          alreadyInSeries: [...known],
          notFound,
          invalid,
        },
      },
      added > 0 ? 201 : 200
    );
  },

  async updateVideo(request: Request, target: SeriesTarget, videoId: string) {
    if (!uuidSchema.safeParse(videoId).success) {
      return jsonError(400, "Invalid video id.");
    }
    const body = await parseBody(request, videoPatchSchema);
    if (!body.ok) return body.response;
    const updated = await getDb()
      .update(videos)
      .set(body.data)
      .where(and(inSeries(videos, target), eq(videos.id, videoId)))
      .returning({ id: videos.id });
    if (updated.length === 0) return jsonError(404, "Video not found.");
    return editorResponse(target);
  },

  /** Removes the video and, with it, everyone's progress on it. */
  async deleteVideo(target: SeriesTarget, videoId: string) {
    if (!uuidSchema.safeParse(videoId).success) {
      return jsonError(400, "Invalid video id.");
    }
    const deleted = await getDb()
      .delete(videos)
      .where(and(inSeries(videos, target), eq(videos.id, videoId)))
      .returning({ id: videos.id });
    if (deleted.length === 0) return jsonError(404, "Video not found.");
    return editorResponse(target);
  },

  async importPlaylist(request: Request, target: SeriesTarget) {
    if (!youtubeApiKey()) return jsonError(503, IMPORT_NEEDS_KEY);
    const body = await parseBody(request, importSchema);
    if (!body.ok) return body.response;
    const playlistId = parseYouTubeUrl(body.data.url)?.playlistId;
    if (!playlistId) {
      return jsonError(400, "Paste a playlist link (one with list=PL…).");
    }
    return applyPlaylist(target, playlistId, { flagMissing: false });
  },

  /** Re-read the playlist: add new videos at the end, flag removed ones. */
  async sync(target: SeriesTarget) {
    if (!youtubeApiKey()) return jsonError(503, IMPORT_NEEDS_KEY);
    const row = await findSeries(target);
    if (!row?.playlistId) {
      return jsonError(409, "Import a playlist before syncing.");
    }
    return applyPlaylist(target, row.playlistId, { flagMissing: true });
  },

  /** Save the editor's list: section headings and videos, in order. */
  async reorder(request: Request, target: SeriesTarget) {
    const body = await parseBody(request, reorderSchema);
    if (!body.ok) return body.response;
    const db = getDb();
    const [sectionRows, videoRows] = await Promise.all([
      db
        .select({ id: seriesSections.id })
        .from(seriesSections)
        .where(inSeries(seriesSections, target)),
      db.select({ id: videos.id }).from(videos).where(inSeries(videos, target)),
    ]);
    const planned = planReorder(body.data.items, {
      videoIds: videoRows.map((row) => row.id),
      sectionIds: sectionRows.map((row) => row.id),
    });
    if (!planned.ok) return jsonError(409, planned.error);
    const { plan } = planned;

    await ensureSeries(target);
    await db.transaction(async (tx) => {
      const sectionIds: string[] = [];
      for (const section of plan.sections) {
        if (section.id) {
          await tx
            .update(seriesSections)
            .set({ title: section.title, sortOrder: section.sortOrder })
            .where(
              and(
                inSeries(seriesSections, target),
                eq(seriesSections.id, section.id)
              )
            );
          sectionIds.push(section.id);
        } else {
          const [created] = await tx
            .insert(seriesSections)
            .values({
              ...target,
              title: section.title,
              sortOrder: section.sortOrder,
            })
            .returning({ id: seriesSections.id });
          sectionIds.push(created!.id);
        }
      }
      if (plan.videos.length > 0) {
        const rows = sql.join(
          plan.videos.map(
            (video) =>
              sql`(${video.id}::uuid, ${
                video.section === null ? null : sectionIds[video.section]
              }::uuid, ${video.sortOrder}::int)`
          ),
          sql`, `
        );
        await tx.execute(sql`
          update ${videos}
          set section_id = v.section_id, sort_order = v.sort_order
          from (values ${rows}) as v(id, section_id, sort_order)
          where ${videos.id} = v.id
            and ${videos.installationId} = ${target.installationId}
            and ${videos.channelId} = ${target.channelId}
        `);
      }
      if (plan.deleteSectionIds.length > 0) {
        await tx
          .delete(seriesSections)
          .where(
            and(
              inSeries(seriesSections, target),
              inArray(seriesSections.id, plan.deleteSectionIds)
            )
          );
      }
    });
    return editorResponse(target);
  },
};
