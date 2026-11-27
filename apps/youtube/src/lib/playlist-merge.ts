export type ExistingVideo = {
  id: string;
  youtubeId: string;
  durationSeconds: number | null;
  removed: boolean;
};

export type IncomingVideo = {
  youtubeId: string;
  title: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
};

export type PlaylistMergePlan = {
  /** New videos, in playlist order, to add at the end of the series. */
  add: IncomingVideo[];
  /** Flagged videos that are back in the playlist. */
  restore: string[];
  /** Videos no longer in the playlist: flagged, never deleted, progress kept. */
  flag: string[];
  /** Durations the series didn't know yet. */
  durations: { id: string; durationSeconds: number }[];
};

/**
 * Merge a playlist into a series. Staff edits (titles, notes, order) are
 * kept. Import (`flagMissing: false`) only adds; sync also flags videos
 * that left the playlist. `room` caps how many new videos fit.
 */
export function planPlaylistMerge(
  existing: readonly ExistingVideo[],
  playlist: readonly IncomingVideo[],
  { flagMissing, room }: { flagMissing: boolean; room: number }
): PlaylistMergePlan {
  const byYoutubeId = new Map(
    existing.map((video) => [video.youtubeId, video])
  );
  const inPlaylist = new Set(playlist.map((video) => video.youtubeId));
  const plan: PlaylistMergePlan = {
    add: [],
    restore: [],
    flag: [],
    durations: [],
  };

  for (const incoming of playlist) {
    const current = byYoutubeId.get(incoming.youtubeId);
    if (!current) {
      if (plan.add.length < room) plan.add.push(incoming);
      continue;
    }
    if (current.removed) plan.restore.push(current.id);
    if (current.durationSeconds === null && incoming.durationSeconds !== null) {
      plan.durations.push({
        id: current.id,
        durationSeconds: incoming.durationSeconds,
      });
    }
  }
  if (flagMissing) {
    plan.flag = existing
      .filter((video) => !video.removed && !inPlaylist.has(video.youtubeId))
      .map((video) => video.id);
  }
  return plan;
}
