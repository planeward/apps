/** An 11-character YouTube video id. */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
/** Playlists (`PL…`), a channel's uploads (`UU…`) and albums (`OL…`). */
const PLAYLIST_ID = /^(?:PL|UU|OL)[A-Za-z0-9_-]{10,64}$/;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

/** Path prefixes whose next segment is the video id. */
const ID_PATHS = new Set(["shorts", "embed", "live", "v", "e"]);

export function isVideoId(value: string): boolean {
  return VIDEO_ID.test(value);
}

export function isPlaylistId(value: string): boolean {
  return PLAYLIST_ID.test(value);
}

export type ParsedYouTubeUrl = {
  videoId: string | null;
  playlistId: string | null;
};

function toUrl(input: string): URL | null {
  const value = /^[a-z][a-z0-9+.-]*:\/\//i.test(input)
    ? input
    : `https://${input}`;
  return URL.canParse(value) ? new URL(value) : null;
}

/**
 * Read a video id and/or playlist id from a YouTube link: `watch?v=`,
 * `youtu.be/`, `shorts/`, `embed/`, `live/` and `playlist?list=`, on any
 * YouTube host. Tracking noise (`si=`, `feature=`, `t=`) is ignored. A bare
 * video or playlist id also works. Returns null when neither is found.
 */
export function parseYouTubeUrl(input: string): ParsedYouTubeUrl | null {
  const value = input.trim();
  if (!value) return null;
  if (isVideoId(value)) return { videoId: value, playlistId: null };
  if (isPlaylistId(value)) return { videoId: null, playlistId: value };

  const url = toUrl(value);
  if (!url) return null;
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);

  let videoId: string | null = null;
  if (host === "youtu.be" || host === "www.youtu.be") {
    videoId = segments[0] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    const [first, second] = segments;
    if (first === "watch") videoId = url.searchParams.get("v");
    else if (first && ID_PATHS.has(first)) videoId = second ?? null;
  } else {
    return null;
  }

  const list = url.searchParams.get("list");
  const result: ParsedYouTubeUrl = {
    videoId: videoId && isVideoId(videoId) ? videoId : null,
    playlistId: list && isPlaylistId(list) ? list : null,
  };
  return result.videoId || result.playlistId ? result : null;
}

/**
 * Video ids from pasted text, one URL (or id) per line, de-duplicated in
 * order. Lines that hold no video id are returned in `invalid`.
 */
export function parseVideoLines(text: string): {
  videoIds: string[];
  invalid: string[];
} {
  const videoIds: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const videoId = parseYouTubeUrl(line)?.videoId;
    if (!videoId) invalid.push(line);
    else if (!videoIds.includes(videoId)) videoIds.push(videoId);
  }
  return { videoIds, invalid };
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function playlistUrl(playlistId: string): string {
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

/** YouTube's default thumbnail, for videos oEmbed can't describe. */
export function defaultThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}
