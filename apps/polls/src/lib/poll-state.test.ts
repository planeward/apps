import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  closePatch,
  pollState,
  reopenPatch,
  stateChangePatch,
} from "./poll-state";

const NOW = new Date("2026-11-27T12:00:00.000Z");
const past = new Date(NOW.getTime() - 60_000);
const future = new Date(NOW.getTime() + 3_600_000);
const later = new Date(NOW.getTime() + 7_200_000);

describe("pollState", () => {
  it("is open with no closing time", () => {
    assert.equal(pollState({ closesAt: null, closedAt: null }, NOW), "open");
  });

  it("is open before closesAt and closed from it", () => {
    assert.equal(pollState({ closesAt: future, closedAt: null }, NOW), "open");
    assert.equal(pollState({ closesAt: NOW, closedAt: null }, NOW), "closed");
    assert.equal(pollState({ closesAt: past, closedAt: null }, NOW), "closed");
  });

  it("is closed once closed by hand", () => {
    assert.equal(
      pollState({ closesAt: future, closedAt: past }, NOW),
      "closed"
    );
  });
});

describe("closePatch", () => {
  it("closes now", () => {
    assert.deepEqual(closePatch({ closesAt: future, closedAt: null }, NOW), {
      closedAt: NOW,
      updatedAt: NOW,
    });
  });

  it("closes a poll that expired by time", () => {
    assert.deepEqual(closePatch({ closesAt: past, closedAt: null }, NOW), {
      closedAt: NOW,
      updatedAt: NOW,
    });
  });

  it("is a no-op when already closed by hand", () => {
    assert.equal(closePatch({ closesAt: null, closedAt: past }, NOW), null);
  });
});

describe("reopenPatch", () => {
  it("keeps a closing time that is still ahead", () => {
    assert.deepEqual(reopenPatch({ closesAt: future, closedAt: past }, NOW), {
      closedAt: null,
      closesAt: future,
      updatedAt: NOW,
    });
  });

  it("clears an expired closing time", () => {
    assert.deepEqual(reopenPatch({ closesAt: past, closedAt: null }, NOW), {
      closedAt: null,
      closesAt: null,
      updatedAt: NOW,
    });
  });

  it("takes a new closing time, or null to clear it", () => {
    assert.equal(
      reopenPatch({ closesAt: past, closedAt: past }, NOW, later).closesAt,
      later
    );
    assert.equal(
      reopenPatch({ closesAt: future, closedAt: past }, NOW, null).closesAt,
      null
    );
  });
});

describe("stateChangePatch", () => {
  const poll = { closesAt: future, closedAt: null };

  it("closes, ignoring closesAt", () => {
    assert.deepEqual(
      stateChangePatch(poll, { closed: true, closesAt: later }, NOW),
      { closedAt: NOW, updatedAt: NOW }
    );
  });

  it("reopens with the new closing time", () => {
    assert.deepEqual(
      stateChangePatch(
        { closesAt: past, closedAt: past },
        { closed: false, closesAt: later },
        NOW
      ),
      { closedAt: null, closesAt: later, updatedAt: NOW }
    );
  });

  it("changes only the closing time", () => {
    assert.deepEqual(stateChangePatch(poll, { closesAt: null }, NOW), {
      closesAt: null,
      updatedAt: NOW,
    });
  });

  it("returns null when nothing changes", () => {
    assert.equal(stateChangePatch(poll, {}, NOW), null);
  });
});
