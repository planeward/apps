import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  checkBaseVersion,
  nextRevisionNumber,
  pageStatus,
  revisionsToPrune,
  uploadsToCollect,
} from "./page-model";

describe("pageStatus", () => {
  const page = {
    hasDraft: true,
    publishedRevisionId: null,
    draftVersion: 3,
    publishedVersion: null,
  };

  it("is empty without a page or a draft", () => {
    assert.equal(pageStatus(null), "empty");
    assert.equal(pageStatus({ ...page, hasDraft: false }), "empty");
  });

  it("is draft-only before the first publish", () => {
    assert.equal(pageStatus(page), "draft-only");
  });

  it("compares the draft version with the published one", () => {
    const published = { ...page, publishedRevisionId: "r1" };
    assert.equal(
      pageStatus({ ...published, publishedVersion: 3 }),
      "published"
    );
    assert.equal(pageStatus({ ...published, publishedVersion: 2 }), "changes");
  });
});

describe("checkBaseVersion", () => {
  it("accepts the current version and reports it otherwise", () => {
    assert.deepEqual(checkBaseVersion(4, 4), { ok: true });
    assert.deepEqual(checkBaseVersion(5, 4), { ok: false, currentVersion: 5 });
  });
});

describe("nextRevisionNumber", () => {
  it("starts at 1 and counts up from the latest", () => {
    assert.equal(nextRevisionNumber(null), 1);
    assert.equal(nextRevisionNumber(undefined), 1);
    assert.equal(nextRevisionNumber(7), 8);
  });
});

describe("revisionsToPrune", () => {
  it("keeps the newest revisions", () => {
    const numbers = Array.from({ length: 53 }, (_, i) => i + 1);
    assert.deepEqual(revisionsToPrune(numbers), [3, 2, 1]);
    assert.deepEqual(revisionsToPrune([1, 2, 3]), []);
    assert.deepEqual(revisionsToPrune([4, 1, 3, 2], { keep: 2 }), [2, 1]);
  });

  it("never prunes the protected revision", () => {
    assert.deepEqual(revisionsToPrune([1, 2, 3], { keep: 1, protect: 1 }), [2]);
  });
});

describe("uploadsToCollect", () => {
  const now = new Date("2026-01-02T12:00:00Z");
  const hoursAgo = (hours: number) =>
    new Date(now.getTime() - hours * 3_600_000);

  it("collects unused attached images and stale unattached ones", () => {
    const collected = uploadsToCollect(
      [
        { id: "used", attachedAt: hoursAgo(1), createdAt: hoursAgo(2) },
        { id: "dropped", attachedAt: hoursAgo(1), createdAt: hoursAgo(2) },
        { id: "fresh", attachedAt: null, createdAt: hoursAgo(1) },
        { id: "stale", attachedAt: null, createdAt: hoursAgo(25) },
        { id: "stale-used", attachedAt: null, createdAt: hoursAgo(30) },
      ],
      new Set(["used", "stale-used"]),
      now
    );
    assert.deepEqual(collected, ["dropped", "stale"]);
  });
});
