import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTableConfig } from "drizzle-orm/pg-core";

import {
  appChannels,
  installations,
  pollBallots,
  pollOptions,
  polls,
  pollVotes,
  webhookDeliveries,
} from "./schema";

function columnNames(table: Parameters<typeof getTableConfig>[0]) {
  return getTableConfig(table)
    .columns.map((column) => column.name)
    .sort();
}

function primaryKeyColumns(table: Parameters<typeof getTableConfig>[0]) {
  return getTableConfig(table)
    .columns.filter((column) => column.primary)
    .map((column) => column.name);
}

describe("installations", () => {
  const config = getTableConfig(installations);

  it("uses snake_case names", () => {
    assert.equal(config.name, "installations");
    assert.deepEqual(columnNames(installations), [
      "granted_permissions",
      "id",
      "installed_at",
      "uninstalled_at",
      "workspace_id",
      "workspace_name",
    ]);
  });

  it("is keyed by installation id", () => {
    assert.deepEqual(primaryKeyColumns(installations), ["id"]);
  });

  it("defaults grantedPermissions to an empty text array", () => {
    const column = config.columns.find((c) => c.name === "granted_permissions");
    assert.ok(column);
    assert.equal(column.getSQLType(), "text[]");
    assert.equal(column.notNull, true);
    assert.equal(column.hasDefault, true);
    assert.deepEqual(column.default, []);
  });

  it("allows a null uninstalledAt and uses timestamptz", () => {
    const uninstalledAt = config.columns.find(
      (c) => c.name === "uninstalled_at"
    );
    assert.equal(uninstalledAt?.notNull, false);
    assert.equal(uninstalledAt?.getSQLType(), "timestamp with time zone");
  });
});

describe("webhook_deliveries", () => {
  it("uses snake_case names and dedupes on delivery_id", () => {
    const config = getTableConfig(webhookDeliveries);
    assert.equal(config.name, "webhook_deliveries");
    assert.deepEqual(columnNames(webhookDeliveries), [
      "delivery_id",
      "event",
      "installation_id",
      "received_at",
    ]);
    assert.deepEqual(primaryKeyColumns(webhookDeliveries), ["delivery_id"]);
    const receivedAt = config.columns.find((c) => c.name === "received_at");
    assert.equal(receivedAt?.hasDefault, true);
  });
});

function indexColumns(table: Parameters<typeof getTableConfig>[0]) {
  return getTableConfig(table).indexes.map((index) =>
    index.config.columns.map((column) =>
      "name" in column ? column.name : null
    )
  );
}

describe("app_channels", () => {
  it("is keyed by (installation_id, channel_id)", () => {
    const config = getTableConfig(appChannels);
    assert.deepEqual(columnNames(appChannels), [
      "added_at",
      "category_id",
      "channel_id",
      "installation_id",
      "name",
    ]);
    assert.deepEqual(
      config.primaryKeys[0]?.columns.map((column) => column.name),
      ["installation_id", "channel_id"]
    );
  });
});

describe("polls", () => {
  const config = getTableConfig(polls);

  it("uses snake_case names and a random uuid key", () => {
    assert.deepEqual(columnNames(polls), [
      "anonymous",
      "channel_id",
      "closed_at",
      "closes_at",
      "created_at",
      "creator_id",
      "creator_name",
      "creator_role",
      "id",
      "installation_id",
      "max_choices",
      "multiple",
      "pinned_at",
      "question",
      "results_visibility",
      "updated_at",
    ]);
    assert.deepEqual(primaryKeyColumns(polls), ["id"]);
  });

  it("stores enums as text, not pgEnum", () => {
    for (const name of ["creator_role", "results_visibility"]) {
      const column = config.columns.find((c) => c.name === name);
      assert.equal(column?.getSQLType(), "text");
    }
  });

  it("indexes (installation_id, channel_id, pinned_at, created_at)", () => {
    assert.deepEqual(indexColumns(polls), [
      ["installation_id", "channel_id", "pinned_at", "created_at"],
    ]);
  });
});

describe("poll_options", () => {
  it("is unique per (poll_id, position) and (poll_id, id)", () => {
    const config = getTableConfig(pollOptions);
    assert.deepEqual(
      config.uniqueConstraints.map((u) => u.columns.map((c) => c.name)),
      [
        ["poll_id", "position"],
        ["poll_id", "id"],
      ]
    );
    assert.equal(config.foreignKeys[0]?.onDelete, "cascade");
  });
});

describe("poll_ballots", () => {
  it("is keyed by (poll_id, voter_id)", () => {
    const config = getTableConfig(pollBallots);
    assert.deepEqual(
      config.primaryKeys[0]?.columns.map((column) => column.name),
      ["poll_id", "voter_id"]
    );
    assert.deepEqual(indexColumns(pollBallots), [
      ["installation_id", "created_at"],
    ]);
  });
});

describe("poll_votes", () => {
  const config = getTableConfig(pollVotes);

  it("is keyed by (poll_id, voter_id, option_id)", () => {
    assert.deepEqual(
      config.primaryKeys[0]?.columns.map((column) => column.name),
      ["poll_id", "voter_id", "option_id"]
    );
  });

  it("cascades from the ballot and from an option of the same poll", () => {
    const keys = config.foreignKeys.map((fk) => {
      const ref = fk.reference();
      return {
        columns: ref.columns.map((c) => c.name),
        foreignTable: getTableConfig(ref.foreignTable).name,
        foreignColumns: ref.foreignColumns.map((c) => c.name),
        onDelete: fk.onDelete,
      };
    });
    assert.deepEqual(keys, [
      {
        columns: ["poll_id", "voter_id"],
        foreignTable: "poll_ballots",
        foreignColumns: ["poll_id", "voter_id"],
        onDelete: "cascade",
      },
      {
        columns: ["poll_id", "option_id"],
        foreignTable: "poll_options",
        foreignColumns: ["poll_id", "id"],
        onDelete: "cascade",
      },
    ]);
  });
});
