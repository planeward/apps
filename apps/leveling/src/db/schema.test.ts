import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTableConfig } from "drizzle-orm/pg-core";

import {
  installations,
  levelBadges,
  levelSettings,
  members,
  messages,
  webhookDeliveries,
  xpEntries,
} from "./schema";

function columnNames(table: Parameters<typeof getTableConfig>[0]) {
  return getTableConfig(table)
    .columns.map((column) => column.name)
    .sort();
}

function compositeKey(table: Parameters<typeof getTableConfig>[0]) {
  return getTableConfig(table).primaryKeys[0]?.columns.map(
    (column) => column.name
  );
}

describe("installations and webhook_deliveries", () => {
  it("keep the columns src/lib/planeward.ts needs", () => {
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

describe("level_settings", () => {
  it("is keyed by installation and starts at ladder version 0", () => {
    const config = getTableConfig(levelSettings);
    const id = config.columns.find((c) => c.name === "installation_id");
    assert.equal(id?.primary, true);
    const version = config.columns.find((c) => c.name === "ladder_version");
    assert.equal(version?.default, 0);
  });

  it("starts with level-up messages off, mentioning, from level 2", () => {
    const config = getTableConfig(levelSettings);
    const column = (name: string) =>
      config.columns.find((c) => c.name === name);
    assert.equal(column("announce_enabled")?.default, false);
    assert.equal(column("announce_channel_id")?.notNull, false);
    assert.equal(column("announce_mention")?.default, true);
    assert.equal(column("announce_min_level")?.default, 2);
    assert.equal(
      column("announce_template")?.default,
      "🎉 {member} reached level {level}: {levelName}!"
    );
    assert.equal(column("announce_last_error")?.notNull, false);
  });
});

describe("members", () => {
  it("is keyed by (installation_id, member_id)", () => {
    assert.deepEqual(compositeKey(members), ["installation_id", "member_id"]);
  });

  it("starts at 0 XP, no badge, level 1 notified, not hidden", () => {
    const config = getTableConfig(members);
    const column = (name: string) =>
      config.columns.find((c) => c.name === name);
    assert.equal(column("xp")?.default, 0);
    assert.equal(column("badge_level")?.notNull, false);
    assert.equal(column("notified_level")?.default, 1);
    assert.equal(column("announced_level")?.default, 0);
    assert.equal(column("hidden_at")?.notNull, false);
  });
});

describe("xp_entries", () => {
  const config = getTableConfig(xpEntries);

  it("dedupes on (installation_id, key)", () => {
    const [constraint] = config.uniqueConstraints;
    assert.deepEqual(
      constraint?.columns.map((column) => column.name),
      ["installation_id", "key"]
    );
  });

  it("keeps reversals instead of deleting rows", () => {
    const reversedAt = config.columns.find((c) => c.name === "reversed_at");
    assert.equal(reversedAt?.notNull, false);
    assert.equal(reversedAt?.getSQLType(), "timestamp with time zone");
  });
});

describe("messages and level_badges", () => {
  it("are keyed per installation", () => {
    assert.deepEqual(compositeKey(messages), ["installation_id", "message_id"]);
    assert.deepEqual(compositeKey(levelBadges), ["installation_id", "level"]);
  });
});
