import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyProgressReport,
  isSeriesComplete,
  isUnlocked,
  resumePosition,
  seriesProgress,
  startingVideo,
  type ProgressState,
} from "./progress";

const NOW = new Date("2026-11-27T12:00:00Z");
const EARLIER = new Date("2026-11-26T12:00:00Z");

function state(overrides: Partial<ProgressState> = {}): ProgressState {
  return {
    positionSeconds: 0,
    maxWatchedSeconds: 0,
    durationSeconds: 600,
    watchedAt: null,
    ...overrides,
  };
}

describe("applyProgressReport", () => {
  it("starts from nothing", () => {
    assert.deepEqual(
      applyProgressReport(null, { position: 30.7, duration: 600.4 }, NOW),
      state({ positionSeconds: 30, maxWatchedSeconds: 30 })
    );
  });

  it("only grows max_watched, even when the viewer seeks back", () => {
    const next = applyProgressReport(
      state({ positionSeconds: 300, maxWatchedSeconds: 300 }),
      { position: 20, duration: 600 },
      NOW
    );
    assert.equal(next.positionSeconds, 20);
    assert.equal(next.maxWatchedSeconds, 300);
    assert.equal(next.watchedAt, null);
  });

  it("marks watched at 90% of the duration, not before", () => {
    const before = applyProgressReport(
      null,
      { position: 539, duration: 600 },
      NOW
    );
    assert.equal(before.watchedAt, null);
    const at = applyProgressReport(
      before,
      { position: 540, duration: 600 },
      NOW
    );
    assert.equal(at.watchedAt, NOW);
  });

  it("marks watched at ENDED and moves the position to the end", () => {
    const next = applyProgressReport(
      state({ positionSeconds: 10, maxWatchedSeconds: 10 }),
      { position: 12, duration: 600, ended: true },
      NOW
    );
    assert.equal(next.watchedAt, NOW);
    assert.equal(next.positionSeconds, 600);
    assert.equal(next.maxWatchedSeconds, 600);
  });

  it("marks watched by hand without a duration (embedding disabled)", () => {
    const next = applyProgressReport(
      null,
      { position: 0, duration: 0, markWatched: true },
      NOW
    );
    assert.equal(next.watchedAt, NOW);
    assert.equal(next.durationSeconds, 0);
  });

  it("keeps the first watched time and a known duration", () => {
    const next = applyProgressReport(
      state({ watchedAt: EARLIER, maxWatchedSeconds: 600 }),
      { position: 5, duration: 0 },
      NOW
    );
    assert.equal(next.watchedAt, EARLIER);
    assert.equal(next.durationSeconds, 600);
    assert.equal(next.positionSeconds, 5);
  });

  it("clamps the position to the duration and ignores junk", () => {
    assert.equal(
      applyProgressReport(null, { position: 9999, duration: 600 }, NOW)
        .positionSeconds,
      600
    );
    const junk = applyProgressReport(
      null,
      { position: Number.NaN, duration: -1 },
      NOW
    );
    assert.deepEqual(junk, state({ durationSeconds: 0 }));
  });
});

describe("resumePosition", () => {
  it("offers to resume in the middle only", () => {
    assert.equal(resumePosition(null), null);
    assert.equal(resumePosition(state({ positionSeconds: 5 })), null);
    assert.equal(resumePosition(state({ positionSeconds: 272 })), 272);
    assert.equal(resumePosition(state({ positionSeconds: 595 })), null);
    assert.equal(
      resumePosition(state({ positionSeconds: 272, durationSeconds: 0 })),
      272
    );
  });
});

describe("isUnlocked", () => {
  const order = ["a", "b", "c"];

  it("opens everything when not sequential", () => {
    assert.equal(isUnlocked(order, new Set(), "c", false), true);
  });

  it("opens N when N-1 is watched, or N already is", () => {
    assert.equal(isUnlocked(order, new Set(), "a", true), true);
    assert.equal(isUnlocked(order, new Set(), "b", true), false);
    assert.equal(isUnlocked(order, new Set(["a"]), "b", true), true);
    assert.equal(isUnlocked(order, new Set(["a"]), "c", true), false);
    assert.equal(isUnlocked(order, new Set(["c"]), "c", true), true);
  });

  it("locks unknown videos", () => {
    assert.equal(isUnlocked(order, new Set(), "z", false), false);
  });
});

describe("series completion", () => {
  const videos = [
    { id: "a", removed: false },
    { id: "b", removed: true },
    { id: "c", removed: false },
  ];

  it("ignores videos removed from the playlist", () => {
    assert.equal(isSeriesComplete(videos, new Set(["a", "c"])), true);
    assert.deepEqual(seriesProgress(videos, new Set(["a", "b"])), {
      watched: 1,
      total: 2,
    });
    assert.equal(isSeriesComplete(videos, new Set(["a", "b"])), false);
  });

  it("is never complete when empty", () => {
    assert.equal(isSeriesComplete([], new Set()), false);
    assert.equal(
      isSeriesComplete([{ id: "a", removed: true }], new Set(["a"])),
      false
    );
  });
});

describe("startingVideo", () => {
  it("picks the first open, unwatched video", () => {
    assert.equal(startingVideo(["a", "b", "c"], new Set(["a"]), true), "b");
    assert.equal(
      startingVideo(["a", "b", "c"], new Set(["a", "c"]), false),
      "b"
    );
    assert.equal(startingVideo(["a", "b"], new Set(["a", "b"]), true), "a");
    assert.equal(startingVideo([], new Set(), true), null);
  });
});
