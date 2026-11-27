import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  draftInputSchema,
  MAX_PAGE_IMAGES,
  parsePageContent,
  publishedTitleSchema,
  versionInputSchema,
} from "./page-input";

const paragraph = (text: string) => ({ type: "p", children: [{ text }] });
const image = (n: number) => ({
  type: "img",
  uploadId: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  children: [{ text: "" }],
});

describe("parsePageContent", () => {
  it("turns mentions into plain text", () => {
    const result = parsePageContent(
      [
        {
          type: "p",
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
      ],
      { allowEmpty: false }
    );
    assert.ok(result.ok);
    assert.deepEqual(result.content, [
      { type: "p", children: [{ text: "Ask " }, { text: "@Ann" }] },
    ]);
  });

  it("allows an empty draft but not an empty page", () => {
    assert.equal(
      parsePageContent([paragraph("")], { allowEmpty: true }).ok,
      true
    );
    assert.deepEqual(parsePageContent([paragraph("")], { allowEmpty: false }), {
      ok: false,
      error: "Write something first.",
    });
  });

  it("accepts up to 2000 blocks and 256 KB", () => {
    const blocks = Array.from({ length: 2000 }, () => paragraph("x"));
    assert.equal(parsePageContent(blocks, { allowEmpty: false }).ok, true);
    assert.equal(
      parsePageContent([...blocks, paragraph("x")], { allowEmpty: false }).ok,
      false
    );
    const long = Array.from({ length: 30 }, () => paragraph("x".repeat(9_000)));
    assert.deepEqual(parsePageContent(long, { allowEmpty: false }), {
      ok: false,
      error: "The page is too long.",
    });
  });

  it("limits images", () => {
    const images = Array.from({ length: MAX_PAGE_IMAGES }, (_, i) => image(i));
    assert.equal(parsePageContent(images, { allowEmpty: false }).ok, true);
    assert.deepEqual(
      parsePageContent([...images, image(MAX_PAGE_IMAGES)], {
        allowEmpty: false,
      }),
      { ok: false, error: `A page can have up to ${MAX_PAGE_IMAGES} images.` }
    );
  });
});

describe("input schemas", () => {
  it("trims draft titles and allows an empty one", () => {
    const parsed = draftInputSchema.parse({
      title: "  Hi ",
      content: [],
      baseVersion: 0,
    });
    assert.equal(parsed.title, "Hi");
    assert.equal(
      draftInputSchema.safeParse({ title: "", content: [], baseVersion: 1 })
        .success,
      true
    );
  });

  it("needs a whole, non-negative base version", () => {
    assert.equal(versionInputSchema.safeParse({}).success, false);
    assert.equal(
      versionInputSchema.safeParse({ baseVersion: -1 }).success,
      false
    );
    assert.equal(
      versionInputSchema.safeParse({ baseVersion: 1.5 }).success,
      false
    );
    assert.equal(
      versionInputSchema.safeParse({ baseVersion: 2 }).success,
      true
    );
  });

  it("needs a published title of 1 to 120 characters", () => {
    assert.equal(publishedTitleSchema.safeParse("  ").success, false);
    assert.equal(publishedTitleSchema.safeParse("x".repeat(120)).success, true);
    assert.equal(
      publishedTitleSchema.safeParse("x".repeat(121)).success,
      false
    );
  });
});
