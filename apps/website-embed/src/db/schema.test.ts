import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";

import {
  accessCodes,
  appChannels,
  embedConfigs,
  installations,
  memberStatus,
  webhookDeliveries,
} from "./schema";

type Table = Parameters<typeof getTableConfig>[0];

function columnNames(table: Table) {
  return getTableConfig(table)
    .columns.map((column) => column.name)
    .sort();
}

function compositeKey(table: Table) {
  const { primaryKeys } = getTableConfig(table);
  assert.equal(primaryKeys.length, 1);
  return primaryKeys[0]!.columns.map((column) => column.name);
}

function indexColumns(table: Table, name: string) {
  const index = getTableConfig(table).indexes.find(
    (entry) => entry.config.name === name
  );
  assert.ok(index, `missing index ${name}`);
  return {
    unique: index.config.unique,
    where: index.config.where,
    columns: index.config.columns.map((column) =>
      "name" in column ? column.name : null
    ),
  };
}

describe("installations and webhook_deliveries", () => {
  it("keep the template's shape", () => {
    assert.deepEqual(columnNames(installations), [
      "granted_permissions",
      "id",
      "installed_at",
      "uninstalled_at",
      "workspace_id",
      "workspace_name",
    ]);
    assert.deepEqual(columnNames(webhookDeliveries), [
      "delivery_id",
      "event",
      "installation_id",
      "received_at",
    ]);
  });
});

describe("app_channels", () => {
  it("is keyed by (installation_id, channel_id)", () => {
    assert.deepEqual(compositeKey(appChannels), [
      "installation_id",
      "channel_id",
    ]);
    assert.deepEqual(columnNames(appChannels), [
      "added_at",
      "category_id",
      "channel_id",
      "installation_id",
      "name",
      "source",
      "updated_at",
    ]);
  });
});

describe("embed_configs", () => {
  const config = getTableConfig(embedConfigs);

  it("is keyed by (installation_id, channel_id)", () => {
    assert.deepEqual(compositeKey(embedConfigs), [
      "installation_id",
      "channel_id",
    ]);
  });

  it("defaults the low-pool threshold to 10 and stores framability as jsonb", () => {
    const threshold = config.columns.find(
      (c) => c.name === "low_pool_threshold"
    );
    assert.equal(threshold?.default, 10);
    const framability = config.columns.find((c) => c.name === "framability");
    assert.equal(framability?.getSQLType(), "jsonb");
    assert.equal(framability?.notNull, false);
  });
});

describe("access_codes", () => {
  it("has a random uuid key", () => {
    const id = getTableConfig(accessCodes).columns.find((c) => c.name === "id");
    assert.equal(id?.getSQLType(), "uuid");
    assert.equal(id?.primary, true);
    assert.equal(id?.hasDefault, true);
  });

  it("keeps codes unique per channel", () => {
    const index = indexColumns(accessCodes, "access_codes_channel_code_key");
    assert.equal(index.unique, true);
    assert.deepEqual(index.columns, ["installation_id", "channel_id", "code"]);
  });

  it("allows one claimed code per holder per channel", () => {
    const index = indexColumns(
      accessCodes,
      "access_codes_one_claimed_per_member_key"
    );
    assert.equal(index.unique, true);
    assert.deepEqual(index.columns, [
      "installation_id",
      "channel_id",
      "member_id",
    ]);
    assert.ok(index.where);
    assert.match(
      new PgDialect().sqlToQuery(index.where).sql,
      /status = 'claimed'/
    );
  });

  it("indexes (installation_id, channel_id, status, created_at)", () => {
    const index = indexColumns(
      accessCodes,
      "access_codes_channel_status_created_idx"
    );
    assert.deepEqual(index.columns, [
      "installation_id",
      "channel_id",
      "status",
      "created_at",
    ]);
  });
});

describe("member_status", () => {
  it("is keyed by (installation_id, member_id) with an event time", () => {
    assert.deepEqual(compositeKey(memberStatus), [
      "installation_id",
      "member_id",
    ]);
    const eventAt = getTableConfig(memberStatus).columns.find(
      (c) => c.name === "event_at"
    );
    assert.equal(eventAt?.getSQLType(), "timestamp with time zone");
    assert.equal(eventAt?.notNull, true);
  });
});
