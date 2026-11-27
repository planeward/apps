import { defaultThumbnail, watchUrl } from "@/lib/youtube-url";

export type VideoDetails = {
  youtubeId: string;
  title: string;
  thumbnailUrl: string;
};

export type OEmbedResult =
  | { ok: true; video: VideoDetails }
  | { ok: false; youtubeId: string; reason: "not_found" };

const TITLE_MAX = 200;

/**
 * Title and thumbnail from YouTube's oEmbed endpoint (no key). Only the
 * video's watch URL is sent. Private and embed-disabled videos answer
 * 401/403: they're kept with a placeholder title, and the player falls back
 * to "Watch on YouTube". A 400/404 means there is no such video.
 */
export async function fetchVideoDetails(
  youtubeId: string,
  fetchImpl: typeof fetch = fetch
): Promise<OEmbedResult> {
  const fallback: VideoDetails = {
    youtubeId,
    title: `YouTube video ${youtubeId}`,
    thumbnailUrl: defaultThumbnail(youtubeId),
  };
  const url = new URL("https://www.youtube.com/oembed");
  url.searchParams.set("url", watchUrl(youtubeId));
  url.searchParams.set("format", "json");

  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    console.warn(`[youtube] oEmbed failed for ${youtubeId}`, error);
    return { ok: true, video: fallback };
  }
  if (response.status === 400 || response.status === 404) {
    return { ok: false, youtubeId, reason: "not_found" };
  }
  if (!response.ok) return { ok: true, video: fallback };

  const body = (await response.json().catch(() => null)) as {
    title?: unknown;
    thumbnail_url?: unknown;
  } | null;
  const title =
    typeof body?.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, TITLE_MAX)
      : fallback.title;
  const thumbnailUrl =
    typeof body?.thumbnail_url === "string" &&
    body.thumbnail_url.startsWith("https://")
      ? body.thumbnail_url
      : fallback.thumbnailUrl;
  return { ok: true, video: { youtubeId, title, thumbnailUrl } };
}
