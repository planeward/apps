import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  activeMentionQuery,
  decodeCommentMentions,
  encodeCommentMentions,
} from "./comment-mentions";
import {
  addedMentions,
  commentMentionIds,
  MAX_MENTIONS,
  resolveMentions,
  splitMentionTokens,
} from "./mentions";

describe("comment mention tokens", () => {
  it("finds distinct ids in order", () => {
    assert.deepEqual(commentMentionIds("@[a] hi @[b] and @[a]"), ["a", "b"]);
  });

  it("splits text and tokens", () => {
    assert.deepEqual(splitMentionTokens("hi @[a]!"), [
      { kind: "text", text: "hi " },
      { kind: "mention", id: "a" },
      { kind: "text", text: "!" },
    ]);
  });
});

describe("encode/decode", () => {
  const ann = { id: "m1", name: "Ann" };
  const annLee = { id: "m2", name: "Ann Lee" };

  it("encodes picked names, longest first, on word boundaries", () => {
    assert.equal(
      encodeCommentMentions("@Ann Lee and @Ann, not @Annie", [ann, annLee]),
      "@[m2] and @[m1], not @Annie"
    );
  });

  it("round-trips through decode", () => {
    const body = "@[m2] and @[m1]";
    const text = decodeCommentMentions(body, [ann, annLee]);
    assert.equal(text, "@Ann Lee and @Ann");
    assert.equal(encodeCommentMentions(text, [ann, annLee]), body);
  });

  it("keeps unknown tokens as typed", () => {
    assert.equal(decodeCommentMentions("@[zz]", []), "@[zz]");
  });
});

describe("activeMentionQuery", () => {
  it("reads the @query before the caret", () => {
    assert.deepEqual(activeMentionQuery("hi @an", 6), {
      query: "an",
      start: 3,
    });
    assert.deepEqual(activeMentionQuery("@", 1), { query: "", start: 0 });
  });

  it("ignores emails and finished words", () => {
    assert.equal(activeMentionQuery("me@an", 5), null);
    assert.equal(activeMentionQuery("@ann done", 9), null);
  });
});

describe("resolveMentions", () => {
  it("keeps active members, at most MAX_MENTIONS, and survives lookup errors", async () => {
    const ids = Array.from({ length: MAX_MENTIONS + 2 }, (_, i) => `m${i}`);
    const resolved = await resolveMentions(ids, async (id) => {
      if (id === "m1") throw new Error("boom");
      if (id === "m2") return null;
      return { id, name: id.toUpperCase() };
    });
    assert.equal(resolved.length, MAX_MENTIONS - 2);
    assert.deepEqual(resolved[0], { id: "m0", name: "M0" });
  });
});

describe("addedMentions", () => {
  it("returns only newly mentioned members", () => {
    assert.deepEqual(
      addedMentions(
        [{ id: "a", name: "A" }],
        [
          { id: "a", name: "A" },
          { id: "b", name: "B" },
        ]
      ),
      [{ id: "b", name: "B" }]
    );
  });
});
