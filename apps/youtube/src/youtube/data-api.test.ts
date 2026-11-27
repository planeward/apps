import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { chunk, fetchPlaylistVideos, YouTubeApiError } from "./data-api";

const ids = Array.from({ length: 60 }, (_, i) =>
  `vid${String(i).padStart(8, "0")}`.slice(0, 11)
);

function fakeYouTube() {
  const requests: URL[] = [];
  const fetchImpl = (async (input: URL | RequestInfo) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.pathname.endsWith("/playlistItems")) {
      const start = url.searchParams.get("pageToken") === "p2" ? 50 : 0;
      const pageIds = ids.slice(start, start + 50);
      return Response.json({
        nextPageToken: start === 0 ? "p2" : undefined,
        items: pageIds.map((id, i) => ({
          snippet: {
            title: i === 0 && start === 0 ? "Private video" : `Video ${id}`,
            thumbnails: { medium: { url: `https://i.ytimg.com/${id}.jpg` } },
          },
          contentDetails: { videoId: id },
        })),
      });
    }
    // videos.list: the first id is private, so YouTube leaves it out.
    const requested = url.searchParams.get("id")!.split(",");
    return Response.json({
      items: requested
        .filter((id) => id !== ids[0])
        .map((id) => ({ id, contentDetails: { duration: "PT4M13S" } })),
    });
  }) as typeof fetch;
  return { fetchImpl, requests };
}

describe("fetchPlaylistVideos", () => {
  it("pages playlistItems, batches videos.list and drops private videos", async () => {
    const { fetchImpl, requests } = fakeYouTube();
    const videos = await fetchPlaylistVideos(
      "PLabcdefghijkl",
      "KEY",
      fetchImpl
    );

    assert.equal(videos.length, 59);
    assert.deepEqual(videos[0], {
      youtubeId: ids[1],
      title: `Video ${ids[1]}`,
      thumbnailUrl: `https://i.ytimg.com/${ids[1]}.jpg`,
      durationSeconds: 253,
    });
    assert.deepEqual(
      requests.map((url) => url.pathname.split("/").at(-1)),
      ["playlistItems", "playlistItems", "videos", "videos"]
    );
    const first = requests[0]!;
    assert.equal(first.searchParams.get("part"), "snippet,contentDetails");
    assert.equal(first.searchParams.get("maxResults"), "50");
    assert.equal(first.searchParams.get("key"), "KEY");
    assert.equal(requests[1]!.searchParams.get("pageToken"), "p2");
    assert.equal(requests[2]!.searchParams.get("part"), "contentDetails");
    assert.equal(requests[2]!.searchParams.get("id")!.split(",").length, 50);
  });

  it("turns API errors into YouTubeApiError", async () => {
    const fetchImpl = (async () =>
      Response.json(
        { error: { message: "API key not valid." } },
        { status: 400 }
      )) as typeof fetch;
    await assert.rejects(
      fetchPlaylistVideos("PLabcdefghijkl", "bad", fetchImpl),
      (error) =>
        error instanceof YouTubeApiError &&
        error.status === 400 &&
        error.message === "API key not valid."
    );
  });
});

describe("chunk", () => {
  it("splits into fixed-size chunks", () => {
    assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
    assert.deepEqual(chunk([], 50), []);
  });
});
