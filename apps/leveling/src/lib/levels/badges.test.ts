import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PlanewardApiError, type CommunityBadge } from "@planeward/sdk/server";

import {
  reconcileMember,
  syncBadgeDefinitions,
  type LevelApi,
  type LevelBadgeStore,
  type LevelContext,
} from "./badges";
import { DEFAULT_LADDER, type Ladder } from "./ladder";
import type { StoredLevelBadge } from "./sync";

const NOW = "2026-11-05T10:00:00.000Z";

function fakeStore(initial: StoredLevelBadge[] = []) {
  const rows = new Map(initial.map((badge) => [badge.level, badge]));
  const store: LevelBadgeStore = {
    async list() {
      return [...rows.values()].map((badge) => ({ ...badge }));
    },
    async save(badge) {
      rows.set(badge.level, { ...badge });
    },
    async remove(level) {
      rows.delete(level);
    },
  };
  return { store, rows };
}

function fakeApi({
  failAward = 0,
  failNotify = 0,
  missingBadgeScope = false,
  missingNotifyScope = false,
  revokeNotFound = false,
} = {}) {
  const calls = {
    upserts: [] as string[],
    deletes: [] as string[],
    awards: [] as string[],
    revokes: [] as string[],
    notifications: [] as { memberIds: string[]; body: string; key?: string }[],
    log: [] as string[],
  };
  let awardFailures = failAward;
  let notifyFailures = failNotify;
  const badge = (key: string, name: string, color: string): CommunityBadge => ({
    id: `badge_${key}`,
    appId: "app_1",
    key,
    name,
    description: "",
    color,
    iconUrl: null,
    createdAt: NOW,
    updatedAt: NOW,
  });
  const scopeError = (scope: string) =>
    new PlanewardApiError(403, "Missing scope", scope);
  const api: LevelApi = {
    community: {
      badges: {
        async upsert(input) {
          if (missingBadgeScope) throw scopeError("COMMUNITY_BADGES_WRITE");
          calls.upserts.push(`${input.key}:${input.name}`);
          return { data: badge(input.key, input.name, input.color) };
        },
        async delete(badgeId) {
          calls.deletes.push(badgeId);
          return { data: { deleted: true } } as never;
        },
      },
      members: {
        badges: {
          async award(memberId, badgeId) {
            if (missingBadgeScope) throw scopeError("COMMUNITY_BADGES_WRITE");
            if (awardFailures > 0) {
              awardFailures -= 1;
              throw new PlanewardApiError(503, "Unavailable");
            }
            calls.awards.push(`${memberId}:${badgeId}`);
            calls.log.push(`award ${badgeId}`);
            return {
              data: { ...badge(badgeId, "", "#000000"), awardedAt: NOW },
            };
          },
          async revoke(memberId, badgeId) {
            if (revokeNotFound) throw new PlanewardApiError(404, "Not found");
            calls.revokes.push(`${memberId}:${badgeId}`);
            calls.log.push(`revoke ${badgeId}`);
            return { data: { revoked: true } } as never;
          },
        },
      },
      notifications: {
        async send(input) {
          if (missingNotifyScope) {
            throw scopeError("COMMUNITY_NOTIFICATIONS_WRITE");
          }
          if (notifyFailures > 0) {
            notifyFailures -= 1;
            throw new PlanewardApiError(503, "Unavailable");
          }
          calls.notifications.push(input);
          return { data: { accepted: [...input.memberIds], skipped: [] } };
        },
      },
    },
  };
  return { api, calls };
}

function context(
  api: LevelApi,
  store: LevelBadgeStore,
  ladder: Ladder = DEFAULT_LADDER
): LevelContext {
  return { installationId: "inst_1", ladder, api, badges: store };
}

function quietly<T>(run: () => Promise<T>): Promise<T> {
  const warn = console.warn;
  console.warn = () => undefined;
  return run().finally(() => {
    console.warn = warn;
  });
}

describe("reconcileMember", () => {
  it("awards the new level before revoking the old one, then notifies", async () => {
    const { store, rows } = fakeStore();
    const { api, calls } = fakeApi();
    const ctx = context(api, store);

    const first = await reconcileMember(
      ctx,
      "cm_1",
      { xp: 6, badgeLevel: null, notifiedLevel: 1, hidden: false },
      { notify: true }
    );
    assert.deepEqual(first, {
      badgeLevel: 2,
      notifiedLevel: 2,
      notified: 2,
      levelUp: 2,
    });

    const second = await reconcileMember(
      ctx,
      "cm_1",
      { xp: 25, badgeLevel: 2, notifiedLevel: 2, hidden: false },
      { notify: true }
    );
    assert.deepEqual(second, {
      badgeLevel: 3,
      notifiedLevel: 3,
      notified: 3,
      levelUp: 3,
    });
    assert.deepEqual(calls.log, [
      "award badge_level-2",
      "award badge_level-3",
      "revoke badge_level-2",
    ]);
    assert.deepEqual(
      calls.notifications.map((n) => [n.key, n.body]),
      [
        ["level-2", "You reached level 2: Member. Keep it up!"],
        ["level-3", "You reached level 3: Regular. Keep it up!"],
      ]
    );
    // Each badge is created once and remembered.
    assert.deepEqual(calls.upserts, ["level-2:Member", "level-3:Regular"]);
    assert.deepEqual([...rows.keys()].sort(), [2, 3]);
  });

  it("levels down silently", async () => {
    const { store } = fakeStore();
    const { api, calls } = fakeApi();
    const result = await reconcileMember(
      context(api, store),
      "cm_1",
      { xp: 10, badgeLevel: 3, notifiedLevel: 3, hidden: false },
      { notify: true }
    );
    assert.deepEqual(result, {
      badgeLevel: 2,
      notifiedLevel: 3,
      notified: null,
      levelUp: null,
    });
    assert.equal(calls.notifications.length, 0);
  });

  it("throws on an API failure so the webhook retries, and the retry finishes", async () => {
    const { store } = fakeStore();
    const { api, calls } = fakeApi({ failAward: 1 });
    const ctx = context(api, store);
    const member = {
      xp: 25,
      badgeLevel: null,
      notifiedLevel: 1,
      hidden: false,
    };

    await assert.rejects(
      reconcileMember(ctx, "cm_1", member, { notify: true }),
      { status: 503 }
    );
    assert.equal(calls.notifications.length, 0);

    const retry = await reconcileMember(ctx, "cm_1", member, { notify: true });
    assert.equal(retry.badgeLevel, 3);
    assert.equal(calls.notifications.length, 1);
    // The badge upserted on the failed attempt is reused.
    assert.equal(calls.upserts.length, 1);
  });

  it("retries a failed notification with the same key", async () => {
    const { store } = fakeStore();
    const { api, calls } = fakeApi({ failNotify: 1 });
    const ctx = context(api, store);
    const member = { xp: 6, badgeLevel: null, notifiedLevel: 1, hidden: false };

    await assert.rejects(
      reconcileMember(ctx, "cm_1", member, { notify: true })
    );
    await reconcileMember(ctx, "cm_1", member, { notify: true });
    assert.deepEqual(
      calls.notifications.map((n) => n.key),
      ["level-2"]
    );
    // Award is idempotent upstream (PUT); repeating it is safe.
    assert.equal(calls.awards.length, 2);
  });

  it("skips badges without the scope, but still notifies", async () => {
    const { store } = fakeStore();
    const { api, calls } = fakeApi({ missingBadgeScope: true });
    const result = await quietly(() =>
      reconcileMember(
        context(api, store),
        "cm_1",
        { xp: 6, badgeLevel: null, notifiedLevel: 1, hidden: false },
        { notify: true }
      )
    );
    assert.deepEqual(result, {
      badgeLevel: null,
      notifiedLevel: 2,
      notified: 2,
      levelUp: 2,
    });
    assert.equal(calls.notifications.length, 1);
  });

  it("keeps the badge when the notification scope is missing", async () => {
    const { store } = fakeStore();
    const { api, calls } = fakeApi({ missingNotifyScope: true });
    const result = await quietly(() =>
      reconcileMember(
        context(api, store),
        "cm_1",
        { xp: 6, badgeLevel: null, notifiedLevel: 1, hidden: false },
        { notify: true }
      )
    );
    assert.deepEqual(result, {
      badgeLevel: 2,
      notifiedLevel: 2,
      notified: null,
      // The chat message still follows the level-up.
      levelUp: 2,
    });
    assert.equal(calls.awards.length, 1);
  });

  it("revokes a hidden member's badge and restores it without a notification", async () => {
    const { store } = fakeStore();
    const { api, calls } = fakeApi();
    const ctx = context(api, store);
    await reconcileMember(
      ctx,
      "cm_1",
      { xp: 25, badgeLevel: null, notifiedLevel: 3, hidden: false },
      { notify: false }
    );

    const hidden = await reconcileMember(
      ctx,
      "cm_1",
      { xp: 25, badgeLevel: 3, notifiedLevel: 3, hidden: true },
      { notify: false }
    );
    assert.deepEqual(hidden, {
      badgeLevel: null,
      notifiedLevel: 3,
      notified: null,
      levelUp: null,
    });
    assert.deepEqual(calls.revokes, ["cm_1:badge_level-3"]);

    const restored = await reconcileMember(
      ctx,
      "cm_1",
      { xp: 25, badgeLevel: null, notifiedLevel: 3, hidden: false },
      { notify: false }
    );
    assert.deepEqual(restored, {
      badgeLevel: 3,
      notifiedLevel: 3,
      notified: null,
      levelUp: null,
    });
    assert.equal(calls.notifications.length, 0);
  });

  it("treats a 404 on revoke as already gone", async () => {
    const { store } = fakeStore([
      { level: 9, badgeId: "badge_old", fingerprint: "stale" },
    ]);
    const { api } = fakeApi({ revokeNotFound: true });
    const result = await reconcileMember(
      context(api, store, DEFAULT_LADDER.slice(0, 3)),
      "cm_1",
      { xp: 50_000, badgeLevel: 9, notifiedLevel: 9, hidden: false },
      { notify: true }
    );
    assert.equal(result.badgeLevel, 3);
  });
});

describe("syncBadgeDefinitions", () => {
  it("renames created badges and deletes removed levels", async () => {
    const { store, rows } = fakeStore();
    const { api, calls } = fakeApi();
    // Create level 2 and 5 badges under the default ladder.
    for (const xp of [6, 160]) {
      await reconcileMember(
        context(api, store),
        `cm_${xp}`,
        { xp, badgeLevel: null, notifiedLevel: 9, hidden: false },
        { notify: false }
      );
    }
    const edited = DEFAULT_LADDER.slice(0, 4).map((rung, index) =>
      index === 1 ? { ...rung, name: "Friend" } : rung
    );
    const result = await syncBadgeDefinitions(context(api, store, edited));
    assert.deepEqual(result, { upserted: 1, removed: 1, blocked: false });
    assert.deepEqual(calls.deletes, ["badge_level-5"]);
    assert.equal(calls.upserts.at(-1), "level-2:Friend");
    assert.deepEqual([...rows.keys()], [2]);

    // A second pass has nothing left to do.
    assert.deepEqual(await syncBadgeDefinitions(context(api, store, edited)), {
      upserted: 0,
      removed: 0,
      blocked: false,
    });
  });

  it("reports a missing scope instead of throwing", async () => {
    const { store } = fakeStore([
      { level: 2, badgeId: "badge_2", fingerprint: "stale" },
    ]);
    const { api } = fakeApi({ missingBadgeScope: true });
    const result = await quietly(() =>
      syncBadgeDefinitions(context(api, store))
    );
    assert.deepEqual(result, { upserted: 0, removed: 0, blocked: true });
  });
});
