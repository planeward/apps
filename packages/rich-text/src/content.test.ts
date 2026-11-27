import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyMentionNames,
  createRichContentSchema,
  parseRichContent,
  richContentOutline,
  richContentSchema,
  stripMentionInputs,
} from "./content";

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

describe("parseRichContent options", () => {
  const tooBig = Array(10).fill(paragraph({ text: "x".repeat(9_000) }));
  const unsupported = [{ type: "iframe", children: [{ text: "" }] }];

  it("keeps Threads' messages by default", () => {
    assert.deepEqual(parseRichContent(unsupported), {
      ok: false,
      error: "The post contains content that isn't supported.",
    });
    assert.deepEqual(parseRichContent(tooBig), {
      ok: false,
      error: "The post is too long.",
    });
    assert.deepEqual(parseRichContent([paragraph({ text: "" })]), {
      ok: false,
      error: "Write something first.",
    });
  });

  it("names the subject in its messages", () => {
    const options = { subject: "page" } as const;
    assert.deepEqual(parseRichContent(unsupported, options), {
      ok: false,
      error: "The page contains content that isn't supported.",
    });
    assert.deepEqual(parseRichContent(tooBig, options), {
      ok: false,
      error: "The page is too long.",
    });
  });

  it("raises or lowers the size limit with maxBytes", () => {
    assert.equal(parseRichContent(tooBig, { maxBytes: 256 * 1024 }).ok, true);
    assert.equal(
      parseRichContent([paragraph({ text: "hello" })], { maxBytes: 10 }).ok,
      false
    );
  });

  it("limits top-level blocks with maxBlocks", () => {
    const blocks = Array(501).fill(paragraph({ text: "x" }));
    assert.equal(parseRichContent(blocks).ok, false);
    assert.equal(parseRichContent(blocks, { maxBlocks: 2000 }).ok, true);
    assert.equal(
      parseRichContent(blocks.slice(0, 3), { maxBlocks: 2 }).ok,
      false
    );
  });

  it("accepts empty content with allowEmpty", () => {
    const result = parseRichContent([paragraph({ text: " " })], {
      allowEmpty: true,
    });
    assert.ok(result.ok);
    assert.equal(result.text, " ");
    assert.deepEqual(result.imageIds, []);
  });
});

describe("createRichContentSchema", () => {
  it("defaults to 500 blocks, like richContentSchema", () => {
    const blocks = Array(501).fill(paragraph({ text: "x" }));
    assert.equal(createRichContentSchema().safeParse(blocks).success, false);
    assert.equal(richContentSchema.safeParse(blocks.slice(1)).success, true);
    assert.equal(
      createRichContentSchema({ maxBlocks: 600 }).safeParse(blocks).success,
      true
    );
  });

  it("still needs at least one block", () => {
    assert.equal(createRichContentSchema().safeParse([]).success, false);
  });
});

describe("richContentOutline", () => {
  it("lists headings with text, indexed among all headings", () => {
    const result = parseRichContent([
      { type: "h1", children: [{ text: "Intro" }] },
      paragraph({ text: "body" }),
      { type: "h2", children: [{ text: "  " }] },
      {
        type: "h2",
        children: [
          { text: "Ask " },
          {
            type: "mention",
            key: "m1",
            value: "Ann",
            children: [{ text: "" }],
          },
        ],
      },
      { type: "hr", children: [{ text: "" }] },
      {
        type: "h3",
        children: [
          { type: "a", url: "https://x.test", children: [{ text: "Links" }] },
        ],
      },
    ]);
    assert.ok(result.ok);
    assert.deepEqual(richContentOutline(result.content), [
      { level: 1, text: "Intro", index: 0 },
      { level: 2, text: "Ask @Ann", index: 2 },
      { level: 3, text: "Links", index: 3 },
    ]);
  });

  it("is empty without headings", () => {
    const result = parseRichContent([paragraph({ text: "x" })]);
    assert.ok(result.ok);
    assert.deepEqual(richContentOutline(result.content), []);
  });
});
