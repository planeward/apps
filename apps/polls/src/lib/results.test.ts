import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { canSeeResults, canSeeVoters, tallies } from "./results";

const base = {
  state: "open" as const,
  hasVoted: false,
  isManager: false,
};

describe("canSeeResults", () => {
  it("always shows `always`", () => {
    assert.equal(canSeeResults({ ...base, resultsVisibility: "always" }), true);
  });

  it("shows `after_vote` once voted, closed, or to a manager", () => {
    const ctx = { ...base, resultsVisibility: "after_vote" as const };
    assert.equal(canSeeResults(ctx), false);
    assert.equal(canSeeResults({ ...ctx, hasVoted: true }), true);
    assert.equal(canSeeResults({ ...ctx, state: "closed" }), true);
    assert.equal(canSeeResults({ ...ctx, isManager: true }), true);
  });

  it("shows `after_close` once closed, or to a manager, not after voting", () => {
    const ctx = { ...base, resultsVisibility: "after_close" as const };
    assert.equal(canSeeResults(ctx), false);
    assert.equal(canSeeResults({ ...ctx, hasVoted: true }), false);
    assert.equal(canSeeResults({ ...ctx, state: "closed" }), true);
    assert.equal(canSeeResults({ ...ctx, isManager: true }), true);
  });
});

describe("canSeeVoters", () => {
  it("needs a public poll and visible results", () => {
    const ctx = { ...base, resultsVisibility: "always" as const };
    assert.equal(canSeeVoters({ ...ctx, anonymous: false }), true);
    assert.equal(canSeeVoters({ ...ctx, anonymous: true }), false);
    assert.equal(
      canSeeVoters({
        ...ctx,
        resultsVisibility: "after_close",
        anonymous: false,
      }),
      false
    );
  });

  it("hides voters of an anonymous poll even from managers", () => {
    assert.equal(
      canSeeVoters({
        ...base,
        isManager: true,
        resultsVisibility: "always",
        anonymous: true,
      }),
      false
    );
  });
});

describe("tallies", () => {
  it("gives each option's share of voters", () => {
    assert.deepEqual(
      tallies(
        ["a", "b", "c"],
        new Map([
          ["a", 1],
          ["b", 2],
        ]),
        3
      ),
      [
        { optionId: "a", count: 1, percent: 33 },
        { optionId: "b", count: 2, percent: 67 },
        { optionId: "c", count: 0, percent: 0 },
      ]
    );
  });

  it("doesn't normalize multiple choice to 100%", () => {
    const result = tallies(
      ["a", "b"],
      new Map([
        ["a", 2],
        ["b", 2],
      ]),
      2
    );
    assert.deepEqual(
      result.map((t) => t.percent),
      [100, 100]
    );
  });

  it("is 0% with no voters", () => {
    assert.deepEqual(tallies(["a"], new Map(), 0), [
      { optionId: "a", count: 0, percent: 0 },
    ]);
  });
});
