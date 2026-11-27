import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTableConfig } from "drizzle-orm/pg-core";

import {
  installations,
  projects,
  projectStatuses,
  projectStatusType,
  taskPriority,
  tasks,
  webhookDeliveries,
} from "./schema";

type Table = Parameters<typeof getTableConfig>[0];

function columnNames(table: Table) {
  return getTableConfig(table)
    .columns.map((column) => column.name)
    .sort();
}

function primaryKeyColumns(table: Table) {
  return getTableConfig(table)
    .columns.filter((column) => column.primary)
    .map((column) => column.name);
}

function indexColumns(table: Table) {
  return Object.fromEntries(
    getTableConfig(table).indexes.map((index) => [
      index.config.name,
      index.config.columns.map((column) =>
        "name" in column ? column.name : null
      ),
    ])
  );
}

describe("installations and webhook_deliveries", () => {
  it("keep their keys", () => {
    assert.deepEqual(primaryKeyColumns(installations), ["id"]);
    assert.deepEqual(primaryKeyColumns(webhookDeliveries), ["delivery_id"]);
  });
});

describe("enums", () => {
  it("use Planeward's values", () => {
    assert.deepEqual(projectStatusType.enumValues, [
      "TODO",
      "IN_PROGRESS",
      "DONE",
    ]);
    assert.deepEqual(taskPriority.enumValues, [
      "NO_PRIORITY",
      "LOW",
      "MEDIUM",
      "HIGH",
      "URGENT",
    ]);
  });
});

describe("projects", () => {
  it("uses Planeward's names and is keyed by owner, not channel", () => {
    const names = columnNames(projects);
    for (const name of ["name", "rank", "archived_at", "owner_kind"]) {
      assert.ok(names.includes(name), name);
    }
    for (const name of ["title", "status", "sort_order", "channel_id"]) {
      assert.ok(!names.includes(name), name);
    }
  });

  it("indexes owner lookups and shared projects", () => {
    assert.deepEqual(indexColumns(projects).projects_owner_idx, [
      "installation_id",
      "owner_kind",
      "owner_id",
      "archived_at",
      "rank",
    ]);
    const shared = getTableConfig(projects).indexes.find(
      (index) => index.config.name === "projects_shared_idx"
    );
    assert.ok(shared?.config.where, "shared index is partial");
  });
});

describe("project_statuses", () => {
  const config = getTableConfig(projectStatuses);

  it("cascades from projects", () => {
    assert.equal(config.foreignKeys[0]?.onDelete, "cascade");
  });

  it("is unique by name per project and by (id, project_id)", () => {
    const uniques = config.uniqueConstraints.map((constraint) =>
      constraint.columns.map((column) => column.name)
    );
    assert.deepEqual(uniques, [
      ["project_id", "name"],
      ["id", "project_id"],
    ]);
  });
});

describe("tasks", () => {
  const config = getTableConfig(tasks);

  it("uses Planeward's names", () => {
    const names = columnNames(tasks);
    for (const name of ["status_id", "description", "rank", "completed_at"]) {
      assert.ok(names.includes(name), name);
    }
    for (const name of ["status", "notes", "sort_order"]) {
      assert.ok(!names.includes(name), name);
    }
  });

  it("references its status within its own project, restricting deletes", () => {
    const foreignKey = config.foreignKeys.find(
      (key) => key.getName() === "tasks_status_project_fk"
    );
    assert.ok(foreignKey);
    const reference = foreignKey.reference();
    assert.deepEqual(
      reference.columns.map((column) => column.name),
      ["status_id", "project_id"]
    );
    assert.deepEqual(
      reference.foreignColumns.map((column) => column.name),
      ["id", "project_id"]
    );
    assert.equal(foreignKey.onDelete, "restrict");
  });

  it("indexes columns and due dates", () => {
    const indexes = indexColumns(tasks);
    assert.deepEqual(indexes.tasks_project_status_rank_idx, [
      "project_id",
      "status_id",
      "rank",
    ]);
    assert.deepEqual(indexes.tasks_installation_due_idx, [
      "installation_id",
      "due_date",
    ]);
  });
});
