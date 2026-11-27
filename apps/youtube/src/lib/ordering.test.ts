import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  appendPosition,
  groupVideos,
  planReorder,
  playbackOrder,
  toFlatList,
} from "./ordering";

const sections = [
  { id: "s2", sortOrder: 1 },
  { id: "s1", sortOrder: 0 },
];
const videos = [
  { id: "v3", sectionId: "s2", sortOrder: 3 },
  { id: "v1", sectionId: "s1", sortOrder: 1 },
  { id: "v0", sectionId: null, sortOrder: 0 },
  { id: "v2", sectionId: "s1", sortOrder: 2 },
  { id: "vx", sectionId: "gone", sortOrder: 4 },
];

describe("groupVideos and playbackOrder", () => {
  it("puts unsectioned videos first, then sections in order", () => {
    assert.deepEqual(
      groupVideos(sections, videos).map((group) => [
        group.section?.id ?? null,
        group.videos.map((video) => video.id),
      ]),
      [
        [null, ["v0", "vx"]],
        ["s1", ["v1", "v2"]],
        ["s2", ["v3"]],
      ]
    );
    assert.deepEqual(
      playbackOrder(sections, videos).map((video) => video.id),
      ["v0", "vx", "v1", "v2", "v3"]
    );
  });

  it("keeps empty sections and skips an empty unsectioned group", () => {
    const groups = groupVideos([{ id: "s1", sortOrder: 0 }], []);
    assert.deepEqual(groups, [
      { section: { id: "s1", sortOrder: 0 }, videos: [] },
    ]);
  });
});

describe("appendPosition", () => {
  it("adds after every video, into the last section", () => {
    assert.deepEqual(appendPosition(sections, videos), {
      sectionId: "s2",
      sortOrder: 5,
    });
    assert.deepEqual(appendPosition([], []), { sectionId: null, sortOrder: 0 });
  });
});

describe("toFlatList", () => {
  it("lists headings followed by their videos", () => {
    assert.deepEqual(
      toFlatList(sections, videos).map((item) => `${item.kind}:${item.id}`),
      [
        "video:v0",
        "video:vx",
        "section:s1",
        "video:v1",
        "video:v2",
        "section:s2",
        "video:v3",
      ]
    );
  });
});

describe("planReorder", () => {
  const existing = { videoIds: ["v1", "v2", "v3"], sectionIds: ["s1", "s2"] };

  it("assigns videos to the heading above them", () => {
    const result = planReorder(
      [
        { kind: "video", id: "v2" },
        { kind: "section", id: "s2", title: "Basics" },
        { kind: "video", id: "v3" },
        { kind: "section", title: "New part" },
        { kind: "video", id: "v1" },
      ],
      existing
    );
    assert.deepEqual(result, {
      ok: true,
      plan: {
        sections: [
          { id: "s2", title: "Basics", sortOrder: 0 },
          { title: "New part", sortOrder: 1 },
        ],
        videos: [
          { id: "v2", section: null, sortOrder: 0 },
          { id: "v3", section: 0, sortOrder: 1 },
          { id: "v1", section: 1, sortOrder: 2 },
        ],
        deleteSectionIds: ["s1"],
      },
    });
  });

  it("rejects missing, repeated or unknown items", () => {
    const missing = planReorder(
      [
        { kind: "video", id: "v1" },
        { kind: "video", id: "v2" },
      ],
      existing
    );
    assert.equal(missing.ok, false);
    const repeated = planReorder(
      [
        { kind: "video", id: "v1" },
        { kind: "video", id: "v1" },
        { kind: "video", id: "v2" },
        { kind: "video", id: "v3" },
      ],
      existing
    );
    assert.equal(repeated.ok, false);
    const unknownSection = planReorder(
      [
        { kind: "section", id: "nope", title: "x" },
        { kind: "video", id: "v1" },
        { kind: "video", id: "v2" },
        { kind: "video", id: "v3" },
      ],
      existing
    );
    assert.equal(unknownSection.ok, false);
  });
});
