import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTableConfig } from "drizzle-orm/pg-core";

import {
  appChannels,
  installations,
  series,
  seriesCompletions,
  seriesSections,
  seriesViewers,
  videoProgress,
  videos,
  webhookDeliveries,
} from "./schema";

type Table = Parameters<typeof getTableConfig>[0];

function columnNames(table: Table) {
  return getTableConfig(table)
    .columns.map((column) => column.name)
    .sort();
}

function compositeKey(table: Table) {
  const [key] = getTableConfig(table).primaryKeys;
  return key?.columns.map((column) => column.name);
}

function seriesForeignKey(table: Table) {
  return getTableConfig(table).foreignKeys.find(
    (key) => key.reference().foreignTable === series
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

describe("app_channels and series", () => {
  it("are keyed by (installation_id, channel_id)", () => {
    assert.deepEqual(compositeKey(appChannels), [
      "installation_id",
      "channel_id",
    ]);
    assert.deepEqual(compositeKey(series), ["installation_id", "channel_id"]);
  });

  it("defaults a series to manual, not sequential, with a badge", () => {
    const columns = getTableConfig(series).columns;
    const find = (name: string) => columns.find((c) => c.name === name);
    assert.equal(find("source")?.default, "manual");
    assert.equal(find("sequential")?.default, false);
    assert.equal(find("completion_badge")?.default, true);
    assert.equal(find("playlist_id")?.notNull, false);
  });
});

describe("series children", () => {
  it("cascade from the series", () => {
    for (const table of [
      seriesSections,
      videos,
      videoProgress,
      seriesCompletions,
      seriesViewers,
    ]) {
      const key = seriesForeignKey(table);
      assert.ok(key, getTableConfig(table).name);
      assert.equal(key.onDelete, "cascade");
    }
  });

  it("keeps a YouTube video once per series", () => {
    const [constraint] = getTableConfig(videos).uniqueConstraints;
    assert.deepEqual(
      constraint?.columns.map((column) => column.name),
      ["installation_id", "channel_id", "youtube_id"]
    );
  });

  it("keys progress and completions on the viewer", () => {
    assert.deepEqual(compositeKey(videoProgress), [
      "installation_id",
      "channel_id",
      "viewer_kind",
      "viewer_id",
      "video_id",
    ]);
    assert.deepEqual(compositeKey(seriesCompletions), [
      "installation_id",
      "channel_id",
      "viewer_kind",
      "viewer_id",
    ]);
  });

  it("keeps progress when a video leaves the playlist", () => {
    const removed = getTableConfig(videos).columns.find(
      (column) => column.name === "removed_from_playlist_at"
    );
    assert.equal(removed?.notNull, false);
    const progressToVideo = getTableConfig(videoProgress).foreignKeys.find(
      (key) => key.reference().foreignTable === videos
    );
    assert.equal(progressToVideo?.onDelete, "cascade");
  });
});
