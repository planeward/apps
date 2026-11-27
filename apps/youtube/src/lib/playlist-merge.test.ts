import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { planPlaylistMerge, type IncomingVideo } from "./playlist-merge";

const incoming = (youtubeId: string, durationSeconds: number | null = 60) =>
  ({
    youtubeId,
    title: youtubeId,
    thumbnailUrl: `https://i.ytimg.com/${youtubeId}.jpg`,
    durationSeconds,
  }) satisfies IncomingVideo;

const existing = [
  { id: "1", youtubeId: "aaaaaaaaaaa", durationSeconds: null, removed: false },
  { id: "2", youtubeId: "bbbbbbbbbbb", durationSeconds: 30, removed: true },
  { id: "3", youtubeId: "ccccccccccc", durationSeconds: 30, removed: false },
];

describe("planPlaylistMerge", () => {
  it("sync adds new videos, restores returning ones and flags the gone", () => {
    const plan = planPlaylistMerge(
      existing,
      [
        incoming("bbbbbbbbbbb"),
        incoming("ddddddddddd"),
        incoming("aaaaaaaaaaa", 90),
      ],
      { flagMissing: true, room: 10 }
    );
    assert.deepEqual(plan, {
      add: [incoming("ddddddddddd")],
      restore: ["2"],
      flag: ["3"],
      durations: [{ id: "1", durationSeconds: 90 }],
    });
  });

  it("import only adds and never flags", () => {
    const plan = planPlaylistMerge(existing, [incoming("eeeeeeeeeee")], {
      flagMissing: false,
      room: 10,
    });
    assert.deepEqual(plan.flag, []);
    assert.deepEqual(plan.add, [incoming("eeeeeeeeeee")]);
  });

  it("stops adding when the series is full", () => {
    const plan = planPlaylistMerge(
      [],
      [incoming("ddddddddddd"), incoming("eeeeeeeeeee")],
      { flagMissing: true, room: 1 }
    );
    assert.deepEqual(
      plan.add.map((video) => video.youtubeId),
      ["ddddddddddd"]
    );
  });

  it("doesn't flag an already flagged video again", () => {
    const plan = planPlaylistMerge(existing, [], {
      flagMissing: true,
      room: 10,
    });
    assert.deepEqual(plan.flag, ["1", "3"]);
  });
});
