import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyTaskUpdate,
  columnsOf,
  doneStatusIds,
  positionAt,
  sortStatuses,
} from "./board-state";
import type { StatusJson, TaskJson } from "./types";

function status(
  id: string,
  type: StatusJson["type"],
  rank: number
): StatusJson {
  return {
    id,
    projectId: "p",
    name: id,
    color: "slate",
    type,
    rank,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function task(id: string, statusId: string, rank: number): TaskJson {
  return {
    id,
    projectId: "p",
    statusId,
    title: id,
    description: "",
    priority: "NO_PRIORITY",
    dueDate: null,
    rank,
    completedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const statuses = [
  status("review", "IN_PROGRESS", 3072),
  status("backlog", "TODO", 1024),
  status("shipped", "DONE", 4096),
  status("ideas", "TODO", 2048),
];

describe("sortStatuses", () => {
  it("orders columns by rank", () => {
    assert.deepEqual(
      sortStatuses(statuses).map((s) => s.id),
      ["backlog", "ideas", "review", "shipped"]
    );
  });
});

describe("columnsOf", () => {
  it("groups by status id, sorted by rank, with empty columns", () => {
    const columns = columnsOf(statuses, [
      task("b", "backlog", 2048),
      task("c", "shipped", 1024),
      task("a", "backlog", 1024),
      task("orphan", "gone", 1024),
    ]);
    assert.deepEqual(
      columns.backlog?.map((t) => t.id),
      ["a", "b"]
    );
    assert.deepEqual(columns.review, []);
    assert.equal(columns.gone, undefined);
  });
});

describe("doneStatusIds", () => {
  it("uses the DONE type, not the name", () => {
    assert.deepEqual([...doneStatusIds(statuses)], ["shipped"]);
  });
});

describe("positionAt", () => {
  it("prefers the task above, then the one below", () => {
    assert.deepEqual(positionAt(["a", "x", "b"], 1), { afterId: "a" });
    assert.deepEqual(positionAt(["x", "b"], 0), { beforeId: "b" });
    assert.deepEqual(positionAt(["x"], 0), {});
  });
});

describe("applyTaskUpdate", () => {
  const tasks = [
    task("a", "backlog", 1024),
    task("b", "backlog", 2048),
    task("c", "review", 1024),
  ];

  it("completes a task moved into a DONE-type column", () => {
    const moved = applyTaskUpdate(tasks, statuses, "a", {
      statusId: "shipped",
    }).find((t) => t.id === "a")!;
    assert.equal(moved.statusId, "shipped");
    assert.ok(moved.completedAt);
    const back = applyTaskUpdate([moved, ...tasks.slice(1)], statuses, "a", {
      statusId: "ideas",
    }).find((t) => t.id === "a")!;
    assert.equal(back.completedAt, null);
  });

  it("places a task after a neighbour in another column", () => {
    const next = applyTaskUpdate(tasks, statuses, "a", {
      statusId: "review",
      afterId: "c",
    });
    assert.deepEqual(
      columnsOf(statuses, next).review?.map((t) => t.id),
      ["c", "a"]
    );
  });

  it("edits fields without moving", () => {
    const edited = applyTaskUpdate(tasks, statuses, "b", {
      title: "Renamed",
    }).find((t) => t.id === "b")!;
    assert.equal(edited.title, "Renamed");
    assert.equal(edited.rank, 2048);
  });
});
