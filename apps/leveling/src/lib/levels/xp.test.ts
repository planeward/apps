import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type {
  AppWebhookEnvelope,
  AppWebhookEventDataMap,
  AppWebhookEventName,
} from "@planeward/sdk/server";

import {
  capChatXp,
  DEFAULT_RULES,
  parseRules,
  planAward,
  planReverse,
  planSet,
  utcDay,
  xpDecision,
} from "./xp";

const NOW = "2026-11-05T10:00:00.000Z";

function envelope<E extends AppWebhookEventName>(
  event: E,
  data: AppWebhookEventDataMap[E]
): AppWebhookEnvelope {
  return {
    event,
    data,
    timestamp: NOW,
    installationId: "inst_1",
    workspaceId: "ws_1",
  } as AppWebhookEnvelope;
}

const message = (
  data: Partial<AppWebhookEventDataMap["community.message.created"]> = {}
) =>
  envelope("community.message.created", {
    id: "msg_1",
    communityId: "com_1",
    channelId: "chan_1",
    replyToId: null,
    authorKind: "member",
    memberId: "cm_author",
    appInstallationId: null,
    authorName: "Ada",
    body: "Hello!",
    createdAt: "2026-11-05T09:30:00.000Z",
    ...data,
  });

const reaction = (
  event: "community.reaction.added" | "community.reaction.removed",
  memberId: string | null = "cm_reactor"
) =>
  envelope(event, {
    messageId: "msg_1",
    communityId: "com_1",
    channelId: "chan_1",
    emoji: "🎉",
    memberId,
    timestamp: NOW,
  });

const registration = (
  event: "event.attendance_classified" | "event.registration_cancelled",
  attendance: AppWebhookEventDataMap["event.attendance_classified"]["attendance"],
  memberId: string | null = "cm_1"
) =>
  envelope(event, {
    id: "reg_1",
    eventId: "evt_1",
    contactId: "contact_1",
    memberId,
    attendance,
  });

describe("xpDecision", () => {
  it("awards a member's message once per message id", () => {
    assert.deepEqual(xpDecision(message(), DEFAULT_RULES), {
      kind: "award",
      memberId: "cm_author",
      key: "message:msg_1",
      source: "message",
      amount: 1,
      occurredAt: new Date("2026-11-05T09:30:00.000Z"),
    });
  });

  it("ignores staff and app messages", () => {
    assert.equal(
      xpDecision(
        message({ authorKind: "staff", memberId: null }),
        DEFAULT_RULES
      ),
      null
    );
    assert.equal(
      xpDecision(
        message({ authorKind: "app", memberId: null, appInstallationId: "i" }),
        DEFAULT_RULES
      ),
      null
    );
  });

  it("reverses a deleted message and the reactions it received", () => {
    const decision = xpDecision(
      envelope("community.message.deleted", {
        id: "msg_1",
        communityId: "com_1",
        channelId: "chan_1",
        memberId: "cm_author",
        timestamp: NOW,
      }),
      DEFAULT_RULES
    );
    assert.deepEqual(decision, {
      kind: "reverse",
      memberId: "cm_author",
      key: "message:msg_1",
      prefix: "reaction:msg_1:",
    });
  });

  it("credits a reaction to the message author, not the reactor", () => {
    const decision = xpDecision(
      reaction("community.reaction.added"),
      DEFAULT_RULES
    );
    assert.equal(decision?.kind, "award-author");
    assert.deepEqual(decision, {
      kind: "award-author",
      messageId: "msg_1",
      reactorId: "cm_reactor",
      key: "reaction:msg_1:cm_reactor:🎉",
      source: "reaction",
      amount: 1,
      occurredAt: new Date(NOW),
    });
  });

  it("reverses the same reaction key on removal", () => {
    assert.deepEqual(
      xpDecision(reaction("community.reaction.removed"), DEFAULT_RULES),
      { kind: "reverse", memberId: null, key: "reaction:msg_1:cm_reactor:🎉" }
    );
  });

  it("ignores reactions without a member (staff or app)", () => {
    assert.equal(
      xpDecision(reaction("community.reaction.added", null), DEFAULT_RULES),
      null
    );
  });

  it("awards lessons and courses per member", () => {
    const module = xpDecision(
      envelope("community.module.completed", {
        moduleId: "mod_1",
        moduleTitle: "Intro",
        chapterId: "ch_1",
        courseId: "course_1",
        courseTitle: "Course",
        communityId: "com_1",
        memberId: "cm_1",
        completedAt: NOW,
      }),
      DEFAULT_RULES
    );
    assert.equal(module?.kind === "award" && module.key, "module:cm_1:mod_1");
    assert.equal(module?.kind === "award" && module.amount, 5);

    const course = xpDecision(
      envelope("community.course.completed", {
        courseId: "course_1",
        courseTitle: "Course",
        communityId: "com_1",
        memberId: "cm_1",
        completedAt: NOW,
      }),
      DEFAULT_RULES
    );
    assert.equal(
      course?.kind === "award" && course.key,
      "course:cm_1:course_1"
    );
    assert.equal(course?.kind === "award" && course.amount, 25);
  });

  it("maps attendance to XP, keyed by registration", () => {
    const amount = (
      attendance: AppWebhookEventDataMap["event.attendance_classified"]["attendance"]
    ) => {
      const decision = xpDecision(
        registration("event.attendance_classified", attendance),
        DEFAULT_RULES
      );
      assert.equal(decision?.kind, "set");
      assert.equal(decision?.kind === "set" && decision.key, "event:reg_1");
      return decision?.kind === "set" ? decision.amount : null;
    };
    assert.equal(amount("ATTENDED"), 10);
    assert.equal(amount("LEFT_EARLY"), 5);
    assert.equal(amount("NO_SHOW"), 0);
    assert.equal(amount("PENDING"), 0);
    assert.equal(amount("UNCLASSIFIED"), 0);
  });

  it("reverses a cancelled registration and skips unknown members", () => {
    assert.deepEqual(
      xpDecision(
        registration("event.registration_cancelled", "PENDING"),
        DEFAULT_RULES
      ),
      { kind: "reverse", memberId: "cm_1", key: "event:reg_1" }
    );
    assert.equal(
      xpDecision(
        registration("event.attendance_classified", "ATTENDED", null),
        DEFAULT_RULES
      ),
      null
    );
  });

  it("ignores events that earn nothing", () => {
    assert.equal(
      xpDecision(
        envelope("community.membership.granted", {
          id: "cm_1",
          communityId: "com_1",
          customerId: "cus_1",
          source: "SUBSCRIPTION",
          status: "ACTIVE",
        }),
        DEFAULT_RULES
      ),
      null
    );
  });
});

describe("utcDay", () => {
  it("spans midnight to midnight UTC", () => {
    const { start, end } = utcDay(new Date("2026-11-05T23:59:59.999Z"));
    assert.equal(start.toISOString(), "2026-11-05T00:00:00.000Z");
    assert.equal(end.toISOString(), "2026-11-06T00:00:00.000Z");
  });
});

describe("capChatXp", () => {
  it("gives the whole amount under the cap", () => {
    assert.equal(capChatXp(1, 10, 50), 1);
  });

  it("gives what's left at the edge, then nothing", () => {
    assert.equal(capChatXp(5, 48, 50), 2);
    assert.equal(capChatXp(1, 50, 50), 0);
    assert.equal(capChatXp(1, 60, 50), 0);
  });

  it("treats a cap of 0 as no cap", () => {
    assert.equal(capChatXp(3, 10_000, 0), 3);
  });
});

describe("ledger plans", () => {
  it("awards once per key and brings a reversed key back", () => {
    assert.deepEqual(planAward(null, 2), {
      action: "insert",
      amount: 2,
      delta: 2,
    });
    assert.deepEqual(planAward({ amount: 2, reversed: false }, 2), {
      action: "none",
      delta: 0,
    });
    assert.deepEqual(planAward({ amount: 2, reversed: true }, 1), {
      action: "restore",
      amount: 1,
      delta: 1,
    });
    assert.deepEqual(planAward(null, 0), { action: "none", delta: 0 });
  });

  it("reverses an active entry exactly once", () => {
    assert.deepEqual(planReverse({ amount: 3, reversed: false }), {
      action: "reverse",
      delta: -3,
    });
    assert.deepEqual(planReverse({ amount: 3, reversed: true }), {
      action: "none",
      delta: 0,
    });
    assert.deepEqual(planReverse(null), { action: "none", delta: 0 });
  });

  it("moves an event entry to its new value", () => {
    assert.deepEqual(planSet(null, 10), {
      action: "insert",
      amount: 10,
      delta: 10,
    });
    assert.deepEqual(planSet({ amount: 10, reversed: false }, 5), {
      action: "update",
      amount: 5,
      delta: -5,
    });
    assert.deepEqual(planSet({ amount: 10, reversed: false }, 10), {
      action: "none",
      delta: 0,
    });
    assert.deepEqual(planSet({ amount: 10, reversed: false }, 0), {
      action: "reverse",
      delta: -10,
    });
    assert.deepEqual(planSet({ amount: 10, reversed: true }, 10), {
      action: "restore",
      amount: 10,
      delta: 10,
    });
  });
});

describe("parseRules", () => {
  it("fills missing rules from the defaults", () => {
    assert.deepEqual(parseRules({ message: 3 }), {
      ...DEFAULT_RULES,
      message: 3,
    });
    assert.deepEqual(parseRules(null), DEFAULT_RULES);
    assert.deepEqual(parseRules({ message: -1 }), DEFAULT_RULES);
  });
});
