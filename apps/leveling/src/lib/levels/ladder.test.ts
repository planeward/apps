import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  badgeFingerprint,
  DEFAULT_LADDER,
  ladderSchema,
  levelBadge,
  levelBadgeKey,
  levelForXp,
  levelProgress,
  MAX_LEVELS,
  parseLadder,
  type Ladder,
} from "./ladder";

describe("DEFAULT_LADDER", () => {
  it("has the 9 planned thresholds and passes its own schema", () => {
    assert.deepEqual(
      DEFAULT_LADDER.map((rung) => rung.minXp),
      [0, 5, 20, 65, 155, 515, 2015, 8015, 33015]
    );
    assert.equal(ladderSchema.safeParse(DEFAULT_LADDER).success, true);
  });
});

describe("levelForXp", () => {
  it("returns the highest level whose threshold is reached", () => {
    assert.equal(levelForXp(DEFAULT_LADDER, 0), 1);
    assert.equal(levelForXp(DEFAULT_LADDER, 4), 1);
    assert.equal(levelForXp(DEFAULT_LADDER, 5), 2);
    assert.equal(levelForXp(DEFAULT_LADDER, 64), 3);
    assert.equal(levelForXp(DEFAULT_LADDER, 65), 4);
    assert.equal(levelForXp(DEFAULT_LADDER, 33015), 9);
    assert.equal(levelForXp(DEFAULT_LADDER, 1_000_000), 9);
  });

  it("treats a negative total as level 1", () => {
    assert.equal(levelForXp(DEFAULT_LADDER, -10), 1);
  });
});

describe("levelProgress", () => {
  it("reports the way to the next level", () => {
    assert.deepEqual(levelProgress(DEFAULT_LADDER, 10), {
      level: 2,
      name: "Member",
      minXp: 5,
      next: { level: 3, name: "Regular", minXp: 20 },
      xpToNext: 10,
      progress: 5 / 15,
    });
  });

  it("is full at the top level", () => {
    const top = levelProgress(DEFAULT_LADDER, 40_000);
    assert.equal(top.level, 9);
    assert.equal(top.next, null);
    assert.equal(top.xpToNext, 0);
    assert.equal(top.progress, 1);
  });
});

describe("ladderSchema", () => {
  const issues = (ladder: unknown) => {
    const result = ladderSchema.safeParse(ladder);
    return result.success ? [] : result.error.issues.map((i) => i.message);
  };

  it("requires level 1 to start at 0", () => {
    assert.deepEqual(issues([{ name: "One", minXp: 1 }]), [
      "Level 1 starts at 0 XP.",
    ]);
  });

  it("requires strictly increasing thresholds", () => {
    assert.deepEqual(
      issues([
        { name: "One", minXp: 0 },
        { name: "Two", minXp: 10 },
        { name: "Three", minXp: 10 },
      ]),
      ["Level 3 needs more XP than level 2."]
    );
  });

  it("rejects duplicate names, case-insensitively", () => {
    assert.deepEqual(
      issues([
        { name: "Rookie", minXp: 0 },
        { name: "rookie", minXp: 5 },
      ]),
      ['"rookie" is used twice.']
    );
  });

  it(`allows 1 to ${MAX_LEVELS} levels`, () => {
    const ladder = (count: number): Ladder =>
      Array.from({ length: count }, (_, index) => ({
        name: `L${index + 1}`,
        minXp: index * 10,
      }));
    assert.equal(ladderSchema.safeParse(ladder(1)).success, true);
    assert.equal(ladderSchema.safeParse(ladder(MAX_LEVELS)).success, true);
    assert.equal(ladderSchema.safeParse(ladder(MAX_LEVELS + 1)).success, false);
    assert.equal(ladderSchema.safeParse([]).success, false);
  });

  it("trims names and rejects blank ones", () => {
    const parsed = ladderSchema.parse([{ name: "  Rookie ", minXp: 0 }]);
    assert.equal(parsed[0]?.name, "Rookie");
    assert.equal(
      ladderSchema.safeParse([{ name: " ", minXp: 0 }]).success,
      false
    );
  });
});

describe("parseLadder", () => {
  it("falls back to the default ladder for bad stored data", () => {
    assert.equal(parseLadder(null), DEFAULT_LADDER);
    assert.equal(parseLadder([{ name: "x", minXp: 3 }]), DEFAULT_LADDER);
  });
});

describe("levelBadge", () => {
  it("uses the stable key level-{n} and a hex color", () => {
    const badge = levelBadge(DEFAULT_LADDER, 3);
    assert.equal(badge.key, "level-3");
    assert.equal(levelBadgeKey(3), "level-3");
    assert.equal(badge.name, "Regular");
    assert.match(badge.color, /^#[0-9a-f]{6}$/);
    assert.equal(badge.description, "Level 3: 20+ XP.");
  });

  it("changes fingerprint on a rename or new threshold only", () => {
    const before = badgeFingerprint(levelBadge(DEFAULT_LADDER, 2));
    const same = badgeFingerprint(
      levelBadge(structuredClone(DEFAULT_LADDER), 2)
    );
    const renamed = DEFAULT_LADDER.map((rung, index) =>
      index === 1 ? { ...rung, name: "Friend" } : rung
    );
    assert.equal(before, same);
    assert.notEqual(before, badgeFingerprint(levelBadge(renamed, 2)));
  });

  it("throws for a level outside the ladder", () => {
    assert.throws(() => levelBadge(DEFAULT_LADDER, 10), RangeError);
  });
});
