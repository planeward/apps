import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { projectStats, withPercent } from "./stats";

describe("withPercent", () => {
  it("is 0 for an empty project", () => {
    assert.deepEqual(withPercent({ done: 0, total: 0, overdue: 0 }), {
      done: 0,
      total: 0,
      overdue: 0,
      percent: 0,
    });
  });

  it("rounds to a whole percent", () => {
    assert.equal(withPercent({ done: 1, total: 3, overdue: 0 }).percent, 33);
    assert.equal(withPercent({ done: 2, total: 3, overdue: 0 }).percent, 67);
    assert.equal(withPercent({ done: 4, total: 4, overdue: 0 }).percent, 100);
  });
});

describe("projectStats", () => {
  it("counts done, total and overdue open tasks", () => {
    const today = "2026-05-10";
    assert.deepEqual(
      projectStats(
        [
          { done: true, dueDate: "2026-05-01" },
          { done: false, dueDate: "2026-05-01" },
          { done: false, dueDate: "2026-05-10" },
          { done: false, dueDate: null },
        ],
        today
      ),
      { total: 4, done: 1, overdue: 1, percent: 25 }
    );
  });
});
