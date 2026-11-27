import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pollRights } from "./poll-access";

const member = (permissions: string[], sub = "cm_1") => ({
  sub,
  role: "member" as const,
  permissions,
});
const mine = { creatorId: "cm_1", creatorRole: "member" as const };
const theirs = { creatorId: "cm_2", creatorRole: "member" as const };

describe("pollRights", () => {
  it("lets an everyday member vote only", () => {
    assert.deepEqual(pollRights(member(["polls.vote"]), theirs), {
      create: false,
      vote: true,
      manage: false,
      pin: false,
    });
  });

  it("lets a creator manage their own polls, not pin them", () => {
    const viewer = member(["polls.vote", "polls.create"]);
    assert.deepEqual(pollRights(viewer, mine), {
      create: true,
      vote: true,
      manage: true,
      pin: false,
    });
    assert.equal(pollRights(viewer, theirs).manage, false);
  });

  it("stops a creator managing once they lose polls.create", () => {
    assert.equal(pollRights(member(["polls.vote"]), mine).manage, false);
  });

  it("lets polls.manage manage and pin any poll", () => {
    assert.deepEqual(pollRights(member(["polls.manage"]), theirs), {
      create: false,
      vote: false,
      manage: true,
      pin: true,
    });
  });

  it("gives the admin role create, manage and pin without keys", () => {
    assert.deepEqual(
      pollRights({ sub: "wm_1", role: "admin", permissions: [] }, theirs),
      { create: true, vote: false, manage: true, pin: true }
    );
  });

  it("treats a member id and a staff id as different creators", () => {
    const viewer = member(["polls.create"], "wm_1");
    assert.equal(
      pollRights(viewer, { creatorId: "wm_1", creatorRole: "admin" }).manage,
      false
    );
  });

  it("works without a poll", () => {
    assert.equal(pollRights(member(["polls.create"])).create, true);
    assert.equal(pollRights(member(["polls.create"])).manage, false);
  });
});
