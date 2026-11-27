import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { appendOrder, GAP, planMove, rankBetween, reindex } from "./ordering";

describe("rankBetween", () => {
  it("starts an empty list at GAP", () => {
    assert.equal(rankBetween(null, null), GAP);
  });

  it("goes one GAP past either end", () => {
    assert.equal(rankBetween(null, 1024), 0);
    assert.equal(rankBetween(2048, null), 3072);
  });

  it("takes the midpoint", () => {
    assert.equal(rankBetween(1024, 2048), 1536);
    assert.equal(rankBetween(1, 4), 2);
  });

  it("has no room between adjacent or equal neighbours", () => {
    assert.equal(rankBetween(5, 6), null);
    assert.equal(rankBetween(5, 5), null);
  });
});

describe("appendOrder", () => {
  it("adds after the last item", () => {
    assert.equal(appendOrder([]), GAP);
    assert.equal(
      appendOrder([
        { id: "a", rank: 1024 },
        { id: "b", rank: 4096 },
      ]),
      4096 + GAP
    );
  });
});

describe("reindex", () => {
  it("spaces ids GAP apart", () => {
    assert.deepEqual(reindex(["a", "b"]), [
      { id: "a", rank: GAP },
      { id: "b", rank: 2 * GAP },
    ]);
  });
});

describe("planMove", () => {
  const column = [
    { id: "a", rank: 1024 },
    { id: "b", rank: 2048 },
    { id: "c", rank: 3072 },
  ];

  it("appends to the end without a position", () => {
    assert.deepEqual(planMove(column, "x", {}), {
      rank: 4096,
      updates: [],
    });
  });

  it("inserts after an item", () => {
    assert.deepEqual(planMove(column, "x", { afterId: "a" }), {
      rank: 1536,
      updates: [],
    });
  });

  it("inserts before an item, including the first", () => {
    assert.deepEqual(planMove(column, "x", { beforeId: "c" }), {
      rank: 2560,
      updates: [],
    });
    assert.deepEqual(planMove(column, "x", { beforeId: "a" }), {
      rank: 0,
      updates: [],
    });
  });

  it("moves within a column, ignoring the item's own slot", () => {
    assert.deepEqual(planMove(column, "a", { afterId: "c" }), {
      rank: 4096,
      updates: [],
    });
    assert.deepEqual(planMove(column, "c", { beforeId: "a" }), {
      rank: 0,
      updates: [],
    });
  });

  it("returns null for an unknown neighbour", () => {
    assert.equal(planMove(column, "x", { afterId: "nope" }), null);
    assert.equal(planMove(column, "x", { beforeId: "x" }), null);
  });

  it("reindexes on a collision", () => {
    const tight = [
      { id: "a", rank: 10 },
      { id: "b", rank: 11 },
      { id: "c", rank: 5000 },
    ];
    assert.deepEqual(planMove(tight, "x", { afterId: "a" }), {
      rank: 2 * GAP,
      updates: [
        { id: "a", rank: GAP },
        { id: "b", rank: 3 * GAP },
        { id: "c", rank: 4 * GAP },
      ],
    });
  });

  it("reindexes when sort orders are duplicated", () => {
    const duplicated = [
      { id: "a", rank: 1024 },
      { id: "b", rank: 1024 },
    ];
    const plan = planMove(duplicated, "x", { afterId: "a" });
    assert.equal(plan?.rank, 2 * GAP);
    assert.deepEqual(plan?.updates, [{ id: "b", rank: 3 * GAP }]);
  });
});
