import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyMentionNames,
  parseRichContent,
  stripMentionInputs,
} from "./rich-content";

const UPLOAD = "6f1c1f3e-5c1a-4c7e-9a3b-2d7c1b0e9f11";

function paragraph(...children: unknown[]) {
  return { type: "p", children };
}

describe("parseRichContent", () => {
  it("accepts the editor's nodes and extracts text, mentions and images", () => {
    const result = parseRichContent([
      { type: "h2", children: [{ text: "Hello", bold: true }] },
      paragraph(
        { text: "Hi " },
        { type: "mention", key: "m1", value: "Ann", children: [{ text: "" }] },
        { text: " see " },
        { type: "a", url: "https://example.com", children: [{ text: "this" }] }
      ),
      {
        type: "img",
        uploadId: UPLOAD,
        url: "blob:x",
        children: [{ text: "" }],
      },
      {
        type: "code_block",
        children: [{ type: "code_line", children: [{ text: "x = 1" }] }],
      },
    ]);
    assert.ok(result.ok);
    assert.equal(result.text, "Hello\nHi @Ann see this\nx = 1");
    assert.deepEqual(result.mentionIds, ["m1"]);
    assert.deepEqual(result.imageIds, [UPLOAD]);
    // The client's image url is never stored.
    assert.equal("url" in result.content[2]!, false);
  });

  it("rejects unknown node types and unsafe links", () => {
    assert.equal(
      parseRichContent([{ type: "iframe", children: [{ text: "" }] }]).ok,
      false
    );
    const link = parseRichContent([
      paragraph({
        type: "a",
        url: "javascript:alert(1)",
        children: [{ text: "x" }],
      }),
    ]);
    assert.deepEqual(link, {
      ok: false,
      error: "Links must be http, https or mailto.",
    });
  });

  it("drops unknown attributes", () => {
    const result = parseRichContent([
      { type: "p", children: [{ text: "x" }], onclick: "evil()" },
    ]);
    assert.ok(result.ok);
    assert.equal("onclick" in result.content[0]!, false);
  });

  it("needs text or an image", () => {
    assert.equal(parseRichContent([paragraph({ text: "  " })]).ok, false);
    assert.equal(
      parseRichContent([
        { type: "img", uploadId: UPLOAD, children: [{ text: "" }] },
      ]).ok,
      true
    );
  });

  it("rejects oversized content", () => {
    const big = [paragraph({ text: "x".repeat(9_000) })];
    assert.equal(parseRichContent(Array(10).fill(big[0])).ok, false);
  });
});

describe("applyMentionNames", () => {
  it("uses Planeward's names and turns unknown members into text", () => {
    const result = parseRichContent([
      paragraph(
        { type: "mention", key: "m1", value: "Fake", children: [{ text: "" }] },
        { type: "mention", key: "m2", value: "Gone", children: [{ text: "" }] }
      ),
    ]);
    assert.ok(result.ok);
    const [block] = applyMentionNames(result.content, new Map([["m1", "Ann"]]));
    assert.deepEqual((block as { children: unknown[] }).children, [
      { type: "mention", key: "m1", value: "Ann", children: [{ text: "" }] },
      { text: "@Gone" },
    ]);
  });
});

describe("stripMentionInputs", () => {
  it("turns an unfinished mention input into text", () => {
    assert.deepEqual(
      stripMentionInputs([
        paragraph({ type: "mention_input", children: [{ text: "an" }] }),
      ]),
      [paragraph({ text: "@an" })]
    );
  });
});
