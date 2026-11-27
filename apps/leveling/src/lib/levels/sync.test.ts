import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { badgeFingerprint, DEFAULT_LADDER, levelBadge } from "./ladder";
import { rankRows } from "./rank";
import {
  levelUpMessage,
  planBadgeDefinitions,
  planMemberSync,
  SYNC_BATCH_SIZE,
  type MemberLevelState,
} from "./sync";

const state = (patch: Partial<MemberLevelState> = {}): MemberLevelState => ({
  xp: 0,
  badgeLevel: null,
  notifiedLevel: 1,
  hidden: false,
  ...patch,
});

describe("planMemberSync", () => {
  it("awards level 1 to a new member without a notification", () => {
    assert.deepEqual(
      planMemberSync(state({ xp: 1 }), DEFAULT_LADDER, { notify: true }),
      {
        targetLevel: 1,
        award: 1,
        revoke: null,
        notifyLevel: null,
        nextNotifiedLevel: 1,
      }
    );
  });

  it("swaps badges and notifies on a new level", () => {
    assert.deepEqual(
      planMemberSync(
        state({ xp: 20, badgeLevel: 2, notifiedLevel: 2 }),
        DEFAULT_LADDER,
        {
          notify: true,
        }
      ),
      {
        targetLevel: 3,
        award: 3,
        revoke: 2,
        notifyLevel: 3,
        nextNotifiedLevel: 3,
      }
    );
  });

  it("does nothing when the badge already matches", () => {
    const plan = planMemberSync(
      state({ xp: 30, badgeLevel: 3, notifiedLevel: 3 }),
      DEFAULT_LADDER,
      { notify: true }
    );
    assert.equal(plan.award, null);
    assert.equal(plan.revoke, null);
    assert.equal(plan.notifyLevel, null);
  });

  it("levels down silently and doesn't re-announce on the way back", () => {
    const down = planMemberSync(
      state({ xp: 10, badgeLevel: 3, notifiedLevel: 3 }),
      DEFAULT_LADDER,
      { notify: true }
    );
    assert.deepEqual(down, {
      targetLevel: 2,
      award: 2,
      revoke: 3,
      notifyLevel: null,
      nextNotifiedLevel: 3,
    });
    const backUp = planMemberSync(
      state({ xp: 25, badgeLevel: 2, notifiedLevel: 3 }),
      DEFAULT_LADDER,
      { notify: true }
    );
    assert.equal(backUp.award, 3);
    assert.equal(backUp.notifyLevel, null);
  });

  it("hides a lapsed member: revoke, no award, no notification", () => {
    assert.deepEqual(
      planMemberSync(
        state({ xp: 100, badgeLevel: 4, notifiedLevel: 4, hidden: true }),
        DEFAULT_LADDER,
        { notify: true }
      ),
      {
        targetLevel: null,
        award: null,
        revoke: 4,
        notifyLevel: null,
        nextNotifiedLevel: 4,
      }
    );
  });

  it("restores silently, counting the level as announced", () => {
    const plan = planMemberSync(
      state({ xp: 200, badgeLevel: null, notifiedLevel: 4 }),
      DEFAULT_LADDER,
      { notify: false }
    );
    assert.equal(plan.award, 5);
    assert.equal(plan.notifyLevel, null);
    assert.equal(plan.nextNotifiedLevel, 5);
  });

  it("re-syncs silently after a ladder edit", () => {
    const easier = DEFAULT_LADDER.map((rung, index) => ({
      ...rung,
      minXp: index * 2,
    }));
    const plan = planMemberSync(
      state({ xp: 10, badgeLevel: 2, notifiedLevel: 2 }),
      easier,
      { notify: false }
    );
    assert.equal(plan.award, 6);
    assert.equal(plan.revoke, 2);
    assert.equal(plan.notifyLevel, null);
    assert.equal(plan.nextNotifiedLevel, 6);
  });

  it("revokes a badge for a level the ladder no longer has", () => {
    const short = DEFAULT_LADDER.slice(0, 3);
    const plan = planMemberSync(
      state({ xp: 10_000, badgeLevel: 8, notifiedLevel: 8 }),
      short,
      { notify: true }
    );
    assert.equal(plan.targetLevel, 3);
    assert.equal(plan.award, 3);
    assert.equal(plan.revoke, 8);
    assert.equal(plan.notifyLevel, null);
  });
});

describe("planBadgeDefinitions", () => {
  const stored = (level: number, ladder = DEFAULT_LADDER) => ({
    level,
    badgeId: `badge_${level}`,
    fingerprint: badgeFingerprint(levelBadge(ladder, level)),
  });

  it("needs nothing when every created badge is current", () => {
    assert.deepEqual(
      planBadgeDefinitions(DEFAULT_LADDER, [stored(1), stored(2)]),
      { upsert: [], remove: [] }
    );
  });

  it("upserts renamed levels and removes levels past the end", () => {
    const edited = DEFAULT_LADDER.slice(0, 4).map((rung, index) =>
      index === 1 ? { ...rung, name: "Friend" } : rung
    );
    const plan = planBadgeDefinitions(edited, [
      stored(6),
      stored(2),
      stored(1),
      stored(9),
    ]);
    assert.deepEqual(plan.upsert, [2]);
    assert.deepEqual(
      plan.remove.map((badge) => badge.level),
      [6, 9]
    );
  });
});

describe("helpers", () => {
  it("re-syncs 25 members per call", () => {
    assert.equal(SYNC_BATCH_SIZE, 25);
  });

  it("names the level in the notification", () => {
    assert.equal(
      levelUpMessage(DEFAULT_LADDER, 3),
      "You reached level 3: Regular. Keep it up!"
    );
  });

  it("ranks ties together", () => {
    assert.deepEqual(
      rankRows([{ score: 9 }, { score: 5 }, { score: 5 }, { score: 1 }]).map(
        (row) => row.rank
      ),
      [1, 2, 2, 4]
    );
  });
});
