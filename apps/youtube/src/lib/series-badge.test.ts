import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PlanewardApiError } from "@planeward/sdk/server";

import {
  recordSeriesCompletion,
  SERIES_CELEBRATE_HREF,
  seriesBadge,
  seriesBadgeKey,
  type BadgeApi,
  type CompletionKey,
  type CompletionStore,
} from "./series-badge";

const KEY: CompletionKey = {
  installationId: "inst_1",
  channelId: "chan_ABC",
  viewerKind: "member",
  viewerId: "member_1",
};

function fakeStore() {
  const rows = new Map<string, { badgeAwarded: boolean }>();
  const id = (key: CompletionKey) =>
    `${key.installationId}/${key.channelId}/${key.viewerKind}/${key.viewerId}`;
  const store: CompletionStore = {
    async claimCompletion(key) {
      if (rows.has(id(key))) return false;
      rows.set(id(key), { badgeAwarded: false });
      return true;
    },
    async releaseCompletion(key) {
      rows.delete(id(key));
    },
    async markBadgeAwarded(key) {
      const row = rows.get(id(key));
      if (row) row.badgeAwarded = true;
    },
  };
  return { store, rows, id };
}

function fakeApi(
  options: { badgeError?: unknown; notifyError?: unknown } = {}
) {
  const calls: string[] = [];
  const api: BadgeApi = {
    community: {
      badges: {
        upsert: async (badge) => {
          calls.push(`upsert:${badge.key}`);
          if (options.badgeError) throw options.badgeError;
          return { data: { id: "badge_1" } } as never;
        },
      },
      members: {
        badges: {
          award: async (memberId, badgeId) => {
            calls.push(`award:${memberId}:${badgeId}`);
            return { data: {} } as never;
          },
        },
      },
      notifications: {
        send: async (input) => {
          calls.push(`notify:${input.memberIds.join(",")}:${input.key}`);
          assert.equal(input.href, SERIES_CELEBRATE_HREF);
          if (options.notifyError) throw options.notifyError;
          return { data: { accepted: input.memberIds, skipped: [] } } as never;
        },
      },
    },
  };
  return { api, calls };
}

describe("seriesBadgeKey", () => {
  it("makes series-<channelId> a lowercase slug of at most 48", () => {
    assert.equal(seriesBadgeKey("chan_ABC"), "series-chan-abc");
    assert.equal(seriesBadgeKey("x".repeat(80)).length, 48);
    assert.match(seriesBadgeKey("a__b--"), /^[a-z0-9][a-z0-9-]*[a-z0-9]$/);
  });

  it("keeps the badge name within 40 characters", () => {
    const badge = seriesBadge(
      "chan",
      "A very long series title that goes on and on"
    );
    assert.ok(badge.name.length <= 40);
    assert.match(badge.color, /^#[0-9a-f]{6}$/);
  });
});

describe("recordSeriesCompletion", () => {
  it("awards and notifies once, from the call that inserts the row", async () => {
    const { store, rows, id } = fakeStore();
    const { api, calls } = fakeApi();
    const deps = { store, planeward: () => api };
    const input = { key: KEY, seriesTitle: "Basics", awardBadge: true };

    assert.deepEqual(await recordSeriesCompletion(input, deps), {
      justCompleted: true,
    });
    assert.deepEqual(await recordSeriesCompletion(input, deps), {
      justCompleted: false,
    });
    assert.deepEqual(calls, [
      "upsert:series-chan-abc",
      "award:member_1:badge_1",
      "notify:member_1:series-chan-abc-complete",
    ]);
    assert.equal(rows.get(id(KEY))?.badgeAwarded, true);
  });

  it("skips the badge for staff and when the toggle is off", async () => {
    for (const input of [
      { key: { ...KEY, viewerKind: "staff" as const }, awardBadge: true },
      { key: KEY, awardBadge: false },
    ]) {
      const { store } = fakeStore();
      const { api, calls } = fakeApi();
      const result = await recordSeriesCompletion(
        { ...input, seriesTitle: "Basics" },
        { store, planeward: () => api }
      );
      assert.equal(result.justCompleted, true);
      assert.deepEqual(calls, []);
    }
  });

  it("warns instead of throwing on a missing scope", async () => {
    const { store, rows, id } = fakeStore();
    const { api, calls } = fakeApi({
      badgeError: new PlanewardApiError(403, "no", "COMMUNITY_BADGES_WRITE"),
    });
    const warn = console.warn;
    const warnings: unknown[] = [];
    console.warn = (message: unknown) => warnings.push(message);
    try {
      const result = await recordSeriesCompletion(
        { key: KEY, seriesTitle: "Basics", awardBadge: true },
        { store, planeward: () => api }
      );
      assert.equal(result.justCompleted, true);
    } finally {
      console.warn = warn;
    }
    assert.equal(warnings.length, 1);
    assert.deepEqual(calls, ["upsert:series-chan-abc"]);
    assert.equal(rows.get(id(KEY))?.badgeAwarded, false);
  });

  it("still marks the award when only the notification scope is missing", async () => {
    const { store, rows, id } = fakeStore();
    const { api } = fakeApi({
      notifyError: new PlanewardApiError(
        403,
        "no",
        "COMMUNITY_NOTIFICATIONS_WRITE"
      ),
    });
    const warn = console.warn;
    console.warn = () => {};
    try {
      await recordSeriesCompletion(
        { key: KEY, seriesTitle: "Basics", awardBadge: true },
        { store, planeward: () => api }
      );
    } finally {
      console.warn = warn;
    }
    assert.equal(rows.get(id(KEY))?.badgeAwarded, true);
  });

  it("releases the row on other failures so the next report retries", async () => {
    const { store, rows, id } = fakeStore();
    const failing = fakeApi({ badgeError: new PlanewardApiError(500, "boom") });
    await assert.rejects(
      recordSeriesCompletion(
        { key: KEY, seriesTitle: "Basics", awardBadge: true },
        { store, planeward: () => failing.api }
      ),
      /boom/
    );
    assert.equal(rows.has(id(KEY)), false);

    const working = fakeApi();
    const retry = await recordSeriesCompletion(
      { key: KEY, seriesTitle: "Basics", awardBadge: true },
      { store, planeward: () => working.api }
    );
    assert.equal(retry.justCompleted, true);
    assert.equal(rows.get(id(KEY))?.badgeAwarded, true);
  });
});
