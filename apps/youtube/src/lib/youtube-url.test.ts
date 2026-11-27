import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isPlaylistId,
  isVideoId,
  parseVideoLines,
  parseYouTubeUrl,
} from "./youtube-url";

const ID = "dQw4w9WgXcQ";
const LIST = "PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG";

describe("parseYouTubeUrl", () => {
  it("reads watch URLs on every YouTube host", () => {
    for (const url of [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&t=42s`,
      `https://m.youtube.com/watch?feature=share&v=${ID}`,
      `https://music.youtube.com/watch?v=${ID}`,
      `www.youtube.com/watch?v=${ID}`,
      `http://www.youtube.com/watch?v=${ID}`,
    ]) {
      assert.deepEqual(parseYouTubeUrl(url), {
        videoId: ID,
        playlistId: null,
      });
    }
  });

  it("reads youtu.be, shorts, embed and live links, ignoring si=", () => {
    for (const url of [
      `https://youtu.be/${ID}`,
      `https://youtu.be/${ID}?si=AbCdEf123`,
      `https://www.youtube.com/shorts/${ID}?si=xyz`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}?rel=0`,
      `https://www.youtube.com/live/${ID}?si=abc`,
    ]) {
      assert.equal(parseYouTubeUrl(url)?.videoId, ID, url);
    }
  });

  it("reads list= alone or next to a video", () => {
    assert.deepEqual(
      parseYouTubeUrl(`https://www.youtube.com/playlist?list=${LIST}`),
      { videoId: null, playlistId: LIST }
    );
    assert.deepEqual(
      parseYouTubeUrl(
        `https://www.youtube.com/watch?v=${ID}&list=${LIST}&index=2&si=q`
      ),
      { videoId: ID, playlistId: LIST }
    );
    assert.deepEqual(parseYouTubeUrl(`https://youtu.be/${ID}?list=${LIST}`), {
      videoId: ID,
      playlistId: LIST,
    });
  });

  it("accepts bare ids", () => {
    assert.deepEqual(parseYouTubeUrl(` ${ID} `), {
      videoId: ID,
      playlistId: null,
    });
    assert.deepEqual(parseYouTubeUrl(LIST), {
      videoId: null,
      playlistId: LIST,
    });
  });

  it("rejects other hosts, bad ids and mixes", () => {
    for (const url of [
      "",
      "not a url",
      `https://vimeo.com/${ID}`,
      `https://evil.example/watch?v=${ID}`,
      "https://www.youtube.com/watch?v=short",
      `https://www.youtube.com/watch?v=${ID}x`,
      "https://www.youtube.com/playlist?list=RDdQw4w9WgXcQ",
      "https://www.youtube.com/@somechannel",
      `https://youtu.be/`,
    ]) {
      assert.equal(parseYouTubeUrl(url), null, url);
    }
  });

  it("drops an invalid list= but keeps the video", () => {
    assert.deepEqual(
      parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}&list=RD${ID}`),
      { videoId: ID, playlistId: null }
    );
  });
});

describe("ids", () => {
  it("validates 11-character video ids", () => {
    assert.equal(isVideoId(ID), true);
    assert.equal(isVideoId("a-b_c1234Z9"), true);
    assert.equal(isVideoId("dQw4w9WgXc"), false);
    assert.equal(isVideoId("dQw4w9WgXc!"), false);
  });

  it("accepts PL, UU and OL playlist ids only", () => {
    assert.equal(isPlaylistId(LIST), true);
    assert.equal(isPlaylistId("UUuAXFkgsw1L7xaCfnd5JJOw"), true);
    assert.equal(
      isPlaylistId("OLAK5uy_kXbT1d6WQ3Pp_yUjVRa3vqQUvN7uMhp1k"),
      true
    );
    assert.equal(isPlaylistId("RDdQw4w9WgXcQ"), false);
    assert.equal(isPlaylistId("PLshort"), false);
    assert.equal(isPlaylistId("WL"), false);
  });
});

describe("parseVideoLines", () => {
  it("returns unique ids in order and the lines it couldn't read", () => {
    const text = [
      `https://youtu.be/${ID}`,
      "",
      "  https://www.youtube.com/watch?v=abcdefghijk  ",
      `https://www.youtube.com/watch?v=${ID}&si=x`,
      "hello",
      `https://www.youtube.com/playlist?list=${LIST}`,
    ].join("\r\n");
    assert.deepEqual(parseVideoLines(text), {
      videoIds: [ID, "abcdefghijk"],
      invalid: ["hello", `https://www.youtube.com/playlist?list=${LIST}`],
    });
  });
});
