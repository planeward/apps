import { parseIsoDuration } from "@/lib/duration";
import { defaultThumbnail, isVideoId } from "@/lib/youtube-url";

const API = "https://www.googleapis.com/youtube/v3";
const PAGE_SIZE = 50;

/** A playlist import reads at most this many videos (10 pages). */
export const MAX_PLAYLIST_VIDEOS = 500;

export type PlaylistVideo = {
  youtubeId: string;
  title: string;
  thumbnailUrl: string;
  durationSeconds: number | null;
};

export class YouTubeApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "YouTubeApiError";
  }
}

type Thumbnails = Record<string, { url?: string } | undefined>;

type PlaylistItemsResponse = {
  nextPageToken?: string;
  items?: {
    snippet?: { title?: string; thumbnails?: Thumbnails };
    contentDetails?: { videoId?: string };
  }[];
};

type VideosResponse = {
  items?: { id?: string; contentDetails?: { duration?: string } }[];
};

async function getJson<T>(
  path: string,
  params: Record<string, string>,
  key: string,
  fetchImpl: typeof fetch
): Promise<T> {
  const url = new URL(`${API}/${path}`);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  url.searchParams.set("key", key);
  const response = await fetchImpl(url, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new YouTubeApiError(
      response.status,
      response.status === 404
        ? "Playlist not found. Check that it's public or unlisted."
        : (body?.error?.message ?? `YouTube answered ${response.status}.`)
    );
  }
  return (await response.json()) as T;
}

function bestThumbnail(thumbnails: Thumbnails | undefined, id: string): string {
  for (const size of ["medium", "high", "standard", "default"]) {
    const url = thumbnails?.[size]?.url;
    if (url?.startsWith("https://")) return url;
  }
  return defaultThumbnail(id);
}

/** Split into chunks of `size`. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * A playlist's videos in playlist order, with durations: `playlistItems.list`
 * paged by `pageToken`, then `videos.list` for up to 50 ids at a time.
 * Private and deleted entries aren't returned by `videos.list`, so they're
 * left out. Only the playlist id and video ids go to YouTube, never viewer
 * data. At most 20 requests, well under the Workers subrequest limit.
 */
export async function fetchPlaylistVideos(
  playlistId: string,
  key: string,
  fetchImpl: typeof fetch = fetch
): Promise<PlaylistVideo[]> {
  const entries: { youtubeId: string; title: string; thumbnailUrl: string }[] =
    [];
  const seen = new Set<string>();
  let pageToken: string | undefined;
  do {
    const page = await getJson<PlaylistItemsResponse>(
      "playlistItems",
      {
        part: "snippet,contentDetails",
        playlistId,
        maxResults: String(PAGE_SIZE),
        ...(pageToken ? { pageToken } : {}),
      },
      key,
      fetchImpl
    );
    for (const item of page.items ?? []) {
      const id = item.contentDetails?.videoId;
      if (!id || !isVideoId(id) || seen.has(id)) continue;
      seen.add(id);
      entries.push({
        youtubeId: id,
        title:
          item.snippet?.title?.trim().slice(0, 200) || `YouTube video ${id}`,
        thumbnailUrl: bestThumbnail(item.snippet?.thumbnails, id),
      });
    }
    pageToken = page.nextPageToken;
  } while (pageToken && entries.length < MAX_PLAYLIST_VIDEOS);

  const durations = new Map<string, number | null>();
  for (const ids of chunk(
    entries.slice(0, MAX_PLAYLIST_VIDEOS).map((entry) => entry.youtubeId),
    PAGE_SIZE
  )) {
    const page = await getJson<VideosResponse>(
      "videos",
      {
        part: "contentDetails",
        id: ids.join(","),
        maxResults: String(PAGE_SIZE),
      },
      key,
      fetchImpl
    );
    for (const item of page.items ?? []) {
      if (!item.id) continue;
      durations.set(
        item.id,
        item.contentDetails?.duration
          ? parseIsoDuration(item.contentDetails.duration)
          : null
      );
    }
  }

  return entries
    .slice(0, MAX_PLAYLIST_VIDEOS)
    .filter((entry) => durations.has(entry.youtubeId))
    .map((entry) => ({
      ...entry,
      durationSeconds: durations.get(entry.youtubeId) ?? null,
    }));
}
