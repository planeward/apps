import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTableConfig } from "drizzle-orm/pg-core";

import {
  channels,
  installations,
  pages,
  revisions,
  uploads,
  webhookDeliveries,
} from "./schema";

type Table = Parameters<typeof getTableConfig>[0];

function columnNames(table: Table) {
  return getTableConfig(table)
    .columns.map((column) => column.name)
    .sort();
}

function column(table: Table, name: string) {
  const found = getTableConfig(table).columns.find((c) => c.name === name);
  assert.ok(found, `${name} exists`);
  return found;
}

function compositeKey(table: Table) {
  return getTableConfig(table).primaryKeys.map((key) =>
    key.columns.map((c) => c.name)
  );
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

describe("channels", () => {
  it("is keyed by installation and channel", () => {
    assert.equal(getTableConfig(channels).name, "channels");
    assert.deepEqual(compositeKey(channels), [
      ["installation_id", "channel_id"],
    ]);
    assert.deepEqual(columnNames(channels), [
      "added_at",
      "category_id",
      "channel_id",
      "first_seen_at",
      "installation_id",
      "name",
    ]);
    assert.equal(column(channels, "name").notNull, false);
    assert.equal(column(channels, "first_seen_at").hasDefault, true);
  });
});

describe("pages", () => {
  it("is keyed by installation and channel", () => {
    assert.deepEqual(compositeKey(pages), [["installation_id", "channel_id"]]);
  });

  it("starts at draft version 0 with no images", () => {
    const version = column(pages, "draft_version");
    assert.equal(version.notNull, true);
    assert.equal(version.default, 0);
    const images = column(pages, "draft_image_ids");
    assert.equal(images.getSQLType(), "uuid[]");
    assert.deepEqual(images.default, []);
    assert.equal(column(pages, "draft_content").notNull, false);
  });

  it("points at its published revision, cleared if the revision goes", () => {
    const [foreignKey] = getTableConfig(pages).foreignKeys;
    assert.equal(foreignKey?.onDelete, "set null");
    assert.equal(
      getTableConfig(foreignKey!.reference().foreignTable).name,
      "revisions"
    );
    assert.equal(column(pages, "published_version").notNull, false);
  });
});

describe("revisions", () => {
  it("is numbered uniquely per page", () => {
    const [constraint] = getTableConfig(revisions).uniqueConstraints;
    assert.deepEqual(
      constraint?.columns.map((c) => c.name),
      ["installation_id", "channel_id", "number"]
    );
  });

  it("stores the content, its text and its images", () => {
    assert.equal(column(revisions, "content").getSQLType(), "jsonb");
    assert.equal(column(revisions, "content_text").notNull, true);
    assert.equal(column(revisions, "image_ids").getSQLType(), "uuid[]");
    assert.equal(column(revisions, "restored_from_number").notNull, false);
  });
});

describe("uploads", () => {
  it("has a unique object key and an optional attachedAt", () => {
    assert.equal(column(uploads, "object_key").isUnique, true);
    assert.equal(column(uploads, "attached_at").notNull, false);
    assert.equal(column(uploads, "created_at").hasDefault, true);
    assert.deepEqual(columnNames(uploads), [
      "attached_at",
      "channel_id",
      "content_type",
      "created_at",
      "id",
      "installation_id",
      "object_key",
      "size",
      "uploader_id",
    ]);
  });
});
