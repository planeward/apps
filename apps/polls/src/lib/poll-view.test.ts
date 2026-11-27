import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toPollJson, type PollRecord, type PollViewInput } from "./poll-view";

const NOW = new Date("2026-11-27T12:00:00.000Z");

const poll: PollRecord = {
  id: "poll_1",
  channelId: "chan_1",
  creatorId: "cm_secret",
  creatorName: "Ada",
  creatorRole: "member",
  question: "Lunch?",
  multiple: false,
  maxChoices: null,
  anonymous: false,
  resultsVisibility: "always",
  closesAt: null,
  closedAt: null,
  pinnedAt: null,
  createdAt: new Date("2026-11-26T12:00:00.000Z"),
};

const member = {
  rights: { vote: true, manage: false, pin: false },
  isManager: false,
  isMine: false,
};

function input(overrides: Partial<PollViewInput> = {}): PollViewInput {
  return {
    poll,
    options: [
      { id: "o1", label: "Pizza", position: 0 },
      { id: "o2", label: "Salad", position: 1 },
    ],
    counts: new Map([
      ["o1", 3],
      ["o2", 1],
    ]),
    voterCount: 4,
    myOptionIds: [],
    viewer: member,
    now: NOW,
    ...overrides,
  };
}

describe("toPollJson", () => {
  it("shows counts and percentages when results are visible", () => {
    const json = toPollJson(input());
    assert.equal(json.resultsVisible, true);
    assert.equal(json.votersVisible, true);
    assert.equal(json.voterCount, 4);
    assert.deepEqual(json.options, [
      { id: "o1", label: "Pizza", count: 3, percent: 75 },
      { id: "o2", label: "Salad", count: 1, percent: 25 },
    ]);
    assert.equal(json.state, "open");
    assert.equal(json.canVote, true);
  });

  it("strips counts to null when results are hidden", () => {
    const json = toPollJson(
      input({ poll: { ...poll, resultsVisibility: "after_close" } })
    );
    assert.equal(json.resultsVisible, false);
    assert.equal(json.votersVisible, false);
    assert.equal(json.voterCount, null);
    for (const option of json.options) {
      assert.equal(option.count, null);
      assert.equal(option.percent, null);
    }
  });

  it("shows `after_vote` results once the viewer voted", () => {
    const hidden = { ...poll, resultsVisibility: "after_vote" as const };
    assert.equal(toPollJson(input({ poll: hidden })).voterCount, null);
    const voted = toPollJson(input({ poll: hidden, myOptionIds: ["o2"] }));
    assert.equal(voted.voterCount, 4);
    assert.deepEqual(voted.myOptionIds, ["o2"]);
  });

  it("shows results to managers", () => {
    const json = toPollJson(
      input({
        poll: { ...poll, resultsVisibility: "after_close" },
        viewer: { ...member, isManager: true },
      })
    );
    assert.equal(json.voterCount, 4);
  });

  it("never includes the creator's id", () => {
    const json = toPollJson(input());
    assert.equal("creatorId" in json, false);
    assert.equal(JSON.stringify(json).includes("cm_secret"), false);
  });

  it("can't be voted on once closed", () => {
    const json = toPollJson(input({ poll: { ...poll, closedAt: NOW } }));
    assert.equal(json.state, "closed");
    assert.equal(json.canVote, false);
  });

  it("serializes dates as ISO strings", () => {
    const json = toPollJson(
      input({ poll: { ...poll, pinnedAt: NOW, closesAt: NOW } })
    );
    assert.equal(json.pinnedAt, NOW.toISOString());
    assert.equal(json.closesAt, NOW.toISOString());
    assert.equal(json.createdAt, "2026-11-26T12:00:00.000Z");
  });
});
