/**
 * Course-style progress rules. Progress is self-reported by the browser's
 * player: fine for a course feel, never proof that someone watched.
 */

/** A video counts as watched once this share of it has been seen. */
export const WATCHED_RATIO = 0.9;

/** How often the player reports progress while playing. */
export const HEARTBEAT_MS = 15_000;

/** Resume prompts skip the first and last few seconds. */
const RESUME_MIN_SECONDS = 10;
const RESUME_TAIL_SECONDS = 10;

export type ProgressState = {
  positionSeconds: number;
  maxWatchedSeconds: number;
  durationSeconds: number;
  watchedAt: Date | null;
};

export type ProgressReport = {
  /** Where the player is now, in seconds. */
  position: number;
  /** The video's length as the player reports it; 0 when unknown. */
  duration: number;
  /** The player fired `ENDED`. */
  ended?: boolean;
  /** "Mark as watched", also for videos that can't be embedded. */
  markWatched?: boolean;
};

function whole(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * The next stored progress after a report. `maxWatchedSeconds` only grows,
 * the known duration is kept when a report has none, and a watched video
 * stays watched: at `ENDED`, at ≥ 90% of its duration, or when marked.
 */
export function applyProgressReport(
  previous: ProgressState | null,
  report: ProgressReport,
  now: Date
): ProgressState {
  const durationSeconds =
    whole(report.duration) || previous?.durationSeconds || 0;
  let positionSeconds = whole(report.position);
  if (durationSeconds > 0)
    positionSeconds = Math.min(positionSeconds, durationSeconds);
  if (report.ended && durationSeconds > 0) positionSeconds = durationSeconds;

  const maxWatchedSeconds = Math.max(
    previous?.maxWatchedSeconds ?? 0,
    positionSeconds
  );
  const reachedThreshold =
    durationSeconds > 0 && maxWatchedSeconds >= durationSeconds * WATCHED_RATIO;
  const watchedAt =
    previous?.watchedAt ??
    (report.ended || report.markWatched || reachedThreshold ? now : null);

  return { positionSeconds, maxWatchedSeconds, durationSeconds, watchedAt };
}

/**
 * Where "Continue from m:ss?" should offer to resume, or null when the
 * viewer barely started or is at the very end.
 */
export function resumePosition(
  progress: Pick<ProgressState, "positionSeconds" | "durationSeconds"> | null
): number | null {
  if (!progress) return null;
  const { positionSeconds, durationSeconds } = progress;
  if (positionSeconds < RESUME_MIN_SECONDS) return null;
  if (
    durationSeconds > 0 &&
    positionSeconds >= durationSeconds - RESUME_TAIL_SECONDS
  ) {
    return null;
  }
  return positionSeconds;
}

/**
 * Sequential series: video N is open when N−1 is watched, or N itself
 * already is. The first video, and every video of a non-sequential series,
 * is always open. `orderedIds` is the playback order of the videos members
 * see (removed videos left out).
 */
export function isUnlocked(
  orderedIds: readonly string[],
  watched: ReadonlySet<string>,
  videoId: string,
  sequential: boolean
): boolean {
  const index = orderedIds.indexOf(videoId);
  if (index === -1) return false;
  if (!sequential || index === 0 || watched.has(videoId)) return true;
  return watched.has(orderedIds[index - 1]!);
}

export type SeriesVideoState = { id: string; removed: boolean };

/** Watched and total counts over the videos still in the series. */
export function seriesProgress(
  videos: readonly SeriesVideoState[],
  watched: ReadonlySet<string>
): { watched: number; total: number } {
  const active = videos.filter((video) => !video.removed);
  return {
    watched: active.filter((video) => watched.has(video.id)).length,
    total: active.length,
  };
}

/**
 * Complete when every video not flagged as removed from the playlist is
 * watched. An empty series is never complete.
 */
export function isSeriesComplete(
  videos: readonly SeriesVideoState[],
  watched: ReadonlySet<string>
): boolean {
  const { watched: done, total } = seriesProgress(videos, watched);
  return total > 0 && done === total;
}

/**
 * The video to open first: the first unwatched one that is open, else the
 * first video.
 */
export function startingVideo(
  orderedIds: readonly string[],
  watched: ReadonlySet<string>,
  sequential: boolean
): string | null {
  const next = orderedIds.find(
    (id) => !watched.has(id) && isUnlocked(orderedIds, watched, id, sequential)
  );
  return next ?? orderedIds[0] ?? null;
}
