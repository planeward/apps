import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createProjectSchema,
  createStatusSchema,
  createTaskSchema,
  DEFAULT_STATUSES,
  deleteStatusSchema,
  myTasksQuerySchema,
  reorderProjectsSchema,
  reorderStatusesSchema,
  updateProjectSchema,
  updateStatusSchema,
  updateTaskSchema,
} from "./task-input";

const ID = "6f1c1d1e-8d0f-4f62-9f53-2d6f6f2b8a01";

describe("createProjectSchema", () => {
  it("trims and fills defaults", () => {
    assert.deepEqual(createProjectSchema.parse({ name: "  Launch  " }), {
      name: "Launch",
      description: "",
      color: "blue",
    });
  });

  it("limits the name to 1–120 and the description to 2000", () => {
    assert.equal(createProjectSchema.safeParse({ name: " " }).success, false);
    assert.equal(
      createProjectSchema.safeParse({ name: "x".repeat(121) }).success,
      false
    );
    assert.equal(
      createProjectSchema.safeParse({ name: "x".repeat(120) }).success,
      true
    );
    assert.equal(
      createProjectSchema.safeParse({
        name: "x",
        description: "x".repeat(2001),
      }).success,
      false
    );
  });

  it("rejects unknown colors", () => {
    assert.equal(
      createProjectSchema.safeParse({ name: "x", color: "#ff0000" }).success,
      false
    );
  });
});

describe("updateProjectSchema", () => {
  it("needs at least one field", () => {
    assert.equal(updateProjectSchema.safeParse({}).success, false);
    assert.deepEqual(updateProjectSchema.parse({ archived: true }), {
      archived: true,
    });
  });
});

describe("reorder schemas", () => {
  it("reject duplicates and non-uuids", () => {
    for (const schema of [reorderProjectsSchema, reorderStatusesSchema]) {
      assert.equal(schema.safeParse({ ids: [ID, ID] }).success, false);
      assert.equal(schema.safeParse({ ids: ["1"] }).success, false);
      assert.equal(schema.safeParse({ ids: [ID] }).success, true);
    }
  });
});

describe("status schemas", () => {
  it("default to an in-progress slate column", () => {
    assert.deepEqual(createStatusSchema.parse({ name: " Review " }), {
      name: "Review",
      color: "slate",
      type: "IN_PROGRESS",
    });
  });

  it("limit names to 1–40 and types to Planeward's", () => {
    assert.equal(createStatusSchema.safeParse({ name: "" }).success, false);
    assert.equal(
      createStatusSchema.safeParse({ name: "x".repeat(41) }).success,
      false
    );
    assert.equal(
      updateStatusSchema.safeParse({ type: "BLOCKED" }).success,
      false
    );
    assert.deepEqual(updateStatusSchema.parse({ type: "DONE" }), {
      type: "DONE",
    });
    assert.equal(updateStatusSchema.safeParse({}).success, false);
  });

  it("takes an optional moveTo on delete", () => {
    assert.deepEqual(deleteStatusSchema.parse({}), {});
    assert.equal(deleteStatusSchema.safeParse({ moveTo: "x" }).success, false);
  });

  it("start projects with To do, Doing and Done", () => {
    assert.deepEqual(
      DEFAULT_STATUSES.map((status) => [status.name, status.type]),
      [
        ["To do", "TODO"],
        ["Doing", "IN_PROGRESS"],
        ["Done", "DONE"],
      ]
    );
  });
});

describe("createTaskSchema", () => {
  it("fills defaults", () => {
    assert.deepEqual(createTaskSchema.parse({ title: "Write copy" }), {
      title: "Write copy",
      description: "",
      priority: "NO_PRIORITY",
      dueDate: null,
    });
  });

  it("limits title and description", () => {
    assert.equal(
      createTaskSchema.safeParse({ title: "x".repeat(201) }).success,
      false
    );
    assert.equal(
      createTaskSchema.safeParse({ title: "x", description: "x".repeat(5001) })
        .success,
      false
    );
  });

  it("uses Planeward's priorities", () => {
    assert.equal(
      createTaskSchema.parse({ title: "x", priority: "URGENT" }).priority,
      "URGENT"
    );
    assert.equal(
      createTaskSchema.safeParse({ title: "x", priority: "none" }).success,
      false
    );
  });

  it("checks due dates", () => {
    assert.equal(
      createTaskSchema.safeParse({ title: "x", dueDate: "2026-02-30" }).success,
      false
    );
  });
});

describe("updateTaskSchema", () => {
  it("accepts a move", () => {
    assert.deepEqual(updateTaskSchema.parse({ statusId: ID, afterId: ID }), {
      statusId: ID,
      afterId: ID,
    });
  });

  it("needs a statusId to position a task", () => {
    assert.equal(updateTaskSchema.safeParse({ beforeId: ID }).success, false);
  });

  it("clears a due date with null", () => {
    assert.deepEqual(updateTaskSchema.parse({ dueDate: null }), {
      dueDate: null,
    });
  });

  it("needs at least one field", () => {
    assert.equal(updateTaskSchema.safeParse({}).success, false);
  });
});

describe("myTasksQuerySchema", () => {
  it("falls back to today", () => {
    assert.equal(myTasksQuerySchema.parse({ range: "week" }).range, "week");
    assert.equal(myTasksQuerySchema.parse({ range: "nope" }).range, "today");
  });
});
