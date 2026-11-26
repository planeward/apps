import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  planCommentNotifications,
  planMentionNotifications,
  sendNotifications,
  threadHref,
} from "./notify";

const thread = { id: "t1", title: "Launch plans" };
const actor = { id: "me", name: "Sam" };

describe("planCommentNotifications", () => {
  it("mentions win over replies, and nobody hears about their own comment", () => {
    const sends = planCommentNotifications({
      thread,
      threadAuthorId: "author",
      earlierCommenterIds: ["c1", "me", "c2", "c1"],
      commentId: "k1",
      actor,
      mentionedIds: ["c2", "me", "x"],
    });
    assert.deepEqual(sends, [
      {
        memberIds: ["c2", "x"],
        body: "Sam mentioned you in “Launch plans”",
        href: threadHref("t1"),
        key: "mention:k1",
      },
      {
        memberIds: ["author", "c1"],
        body: "Sam replied to “Launch plans”",
        href: "/experience?thread=t1",
        key: "comment:k1",
      },
    ]);
  });

  it("splits more than 100 recipients into batches", () => {
    const sends = planCommentNotifications({
      thread,
      threadAuthorId: "author",
      earlierCommenterIds: Array.from({ length: 150 }, (_, i) => `c${i}`),
      commentId: "k1",
      actor,
      mentionedIds: [],
    });
    assert.deepEqual(
      sends.map((send) => send.memberIds.length),
      [100, 51]
    );
  });

  it("skips the author replying to their own thread", () => {
    const sends = planCommentNotifications({
      thread,
      threadAuthorId: "me",
      earlierCommenterIds: [],
      commentId: "k1",
      actor,
      mentionedIds: [],
    });
    assert.deepEqual(sends, []);
  });
});

describe("planMentionNotifications", () => {
  it("sends one per member with a per-member key", () => {
    const sends = planMentionNotifications({
      thread,
      postId: "p1",
      actor,
      mentionedIds: ["a", "me", "a"],
    });
    assert.deepEqual(sends, [
      {
        memberIds: ["a"],
        body: "Sam mentioned you in “Launch plans”",
        href: "/experience?thread=t1",
        key: "mention:p1:a",
      },
    ]);
  });
});

describe("sendNotifications", () => {
  it("never throws when a send fails", async () => {
    const sent: string[] = [];
    const original = console.error;
    console.error = () => {};
    try {
      await sendNotifications(
        [
          { memberIds: ["a"], body: "x", href: "/", key: "1" },
          { memberIds: ["b"], body: "y", href: "/", key: "2" },
        ],
        async (input) => {
          if (input.key === "1") throw new Error("down");
          sent.push(input.key!);
        }
      );
    } finally {
      console.error = original;
    }
    assert.deepEqual(sent, ["2"]);
  });
});
