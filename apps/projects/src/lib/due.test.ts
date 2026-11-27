import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  addDays,
  dueState,
  isDateString,
  isOverdue,
  rangeBounds,
  todayUtc,
} from "./due";

describe("todayUtc", () => {
  it("uses the UTC date", () => {
    assert.equal(todayUtc(new Date("2026-03-01T23:30:00-05:00")), "2026-03-02");
    assert.equal(todayUtc(new Date("2026-03-01T00:10:00Z")), "2026-03-01");
  });
});

describe("isDateString", () => {
  it("accepts real dates only", () => {
    assert.equal(isDateString("2026-02-28"), true);
    assert.equal(isDateString("2028-02-29"), true);
    assert.equal(isDateString("2026-02-29"), false);
    assert.equal(isDateString("2026-13-01"), false);
    assert.equal(isDateString("2026-1-01"), false);
    assert.equal(isDateString("tomorrow"), false);
  });
});

describe("addDays", () => {
  it("crosses months and years", () => {
    assert.equal(addDays("2026-01-31", 1), "2026-02-01");
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  });
});

describe("rangeBounds", () => {
  it("splits overdue, today and the next 7 days", () => {
    assert.deepEqual(rangeBounds("overdue", "2026-05-10"), {
      from: null,
      to: "2026-05-09",
    });
    assert.deepEqual(rangeBounds("today", "2026-05-10"), {
      from: "2026-05-10",
      to: "2026-05-10",
    });
    assert.deepEqual(rangeBounds("week", "2026-05-10"), {
      from: "2026-05-11",
      to: "2026-05-17",
    });
  });
});

describe("dueState", () => {
  const today = "2026-05-10";
  it("buckets due dates", () => {
    assert.equal(dueState(null, today), null);
    assert.equal(dueState("2026-05-09", today), "overdue");
    assert.equal(dueState("2026-05-10", today), "today");
    assert.equal(dueState("2026-05-11", today), "week");
    assert.equal(dueState("2026-05-17", today), "week");
    assert.equal(dueState("2026-05-18", today), "later");
  });
});

describe("isOverdue", () => {
  it("ignores done tasks", () => {
    const today = "2026-05-10";
    assert.equal(
      isOverdue({ done: false, dueDate: "2026-05-01" }, today),
      true
    );
    assert.equal(
      isOverdue({ done: true, dueDate: "2026-05-01" }, today),
      false
    );
    assert.equal(isOverdue({ done: false, dueDate: null }, today), false);
  });
});
