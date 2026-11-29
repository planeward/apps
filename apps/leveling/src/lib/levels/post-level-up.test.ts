import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  PlanewardApiError,
  type CommunityAppMember,
} from "@planeward/sdk/server";

import { DEFAULT_ANNOUNCE, type AnnounceSettings } from "./announce";
import { DEFAULT_LADDER } from "./ladder";
import {
  postLevelUp,
  type AnnounceApi,
  type AnnounceContext,
  type AnnounceStore,
} from "./post-level-up";
import { planMemberSync } from "./sync";

const on: AnnounceSettings = {
  ...DEFAULT_ANNOUNCE,
  enabled: true,
  channelId: "channel_general",
};

/** One member's row: what the claim and release touch. */
function fakeStore(
  initial: {
    announcedLevel?: number;
    notifiedLevel?: number;
    hidden?: boolean;
    displayName?: string | null;
  } = {}
) {
  const row = {
    xp: 25,
    displayName:
      initial.displayName === undefined ? "Ada" : initial.displayName,
    announcedLevel: initial.announcedLevel ?? 0,
    notifiedLevel: initial.notifiedLevel ?? 3,
    hidden: initial.hidden ?? false,
  };
  const errors: (string | null)[] = [];
  const store: AnnounceStore = {
    async claim(level) {
      if (row.announcedLevel >= level || row.hidden) return null;
      row.announcedLevel = level;
      return { xp: row.xp, displayName: row.displayName };
    },
    async release({ level, previousNotifiedLevel }) {
      if (row.announcedLevel !== level) return;
      row.announcedLevel = previousNotifiedLevel;
      if (row.notifiedLevel === level) {
        row.notifiedLevel = previousNotifiedLevel;
      }
    },
    async recordError(code) {
      errors.push(code);
    },
    async clearError() {
      errors.push(null);
    },
  };
  return { store, row, errors };
}

function fakeApi(fail: unknown[] = []) {
  const posts: { channelId: string; body: string }[] = [];
  const failures = [...fail];
  const api: AnnounceApi = {
    community: {
      messages: {
        async create(channelId, input) {
          const failure = failures.shift();
          if (failure) throw failure;
          posts.push({ channelId, body: input.body });
          return { data: { id: `msg_${posts.length}` } } as never;
        },
      },
      members: {
        async get(memberId) {
          return {
            data: { id: memberId, displayName: "Grace" } as CommunityAppMember,
          };
        },
      },
    },
  };
  return { api, posts };
}

function context(
  store: AnnounceStore,
  api: AnnounceApi,
  overrides: Partial<AnnounceContext> = {}
): AnnounceContext {
  return {
    installationId: "inst_1",
    memberId: "member_7",
    settings: on,
    ladder: DEFAULT_LADDER,
    api,
    store,
    hasError: false,
    ...overrides,
  };
}

const levelUp = { level: 3, previousNotifiedLevel: 2 };
const quiet = () => {
  const warn = console.warn;
  console.warn = () => {};
  return () => {
    console.warn = warn;
  };
};

describe("postLevelUp", () => {
  it("posts once, with the mention, and a redelivery posts nothing", async () => {
    const { store } = fakeStore();
    const { api, posts } = fakeApi();
    assert.equal(await postLevelUp(context(store, api), levelUp), "posted");
    assert.equal(await postLevelUp(context(store, api), levelUp), "duplicate");
    assert.deepEqual(posts, [
      {
        channelId: "channel_general",
        body: "🎉 @[member_7] reached level 3: Regular!",
      },
    ]);
  });

  it("posts nothing when off, without a channel, or below the minimum level", async () => {
    const { store, row } = fakeStore();
    const { api, posts } = fakeApi();
    for (const settings of [
      DEFAULT_ANNOUNCE,
      { ...on, channelId: null },
      { ...on, minLevel: 4 },
    ]) {
      assert.equal(
        await postLevelUp(context(store, api, { settings }), levelUp),
        "skipped"
      );
    }
    assert.equal(posts.length, 0);
    assert.equal(row.announcedLevel, 0, "nothing is claimed");
  });

  it("posts nothing for a hidden member", async () => {
    const { store } = fakeStore({ hidden: true });
    const { api, posts } = fakeApi();
    assert.equal(await postLevelUp(context(store, api), levelUp), "duplicate");
    assert.equal(posts.length, 0);
  });

  it("looks the name up when the app doesn't have it", async () => {
    const { store } = fakeStore({ displayName: null });
    const { api, posts } = fakeApi();
    await postLevelUp(
      context(store, api, { settings: { ...on, mention: false } }),
      levelUp
    );
    assert.equal(posts[0]?.body, "🎉 Grace reached level 3: Regular!");
  });

  it("releases the claim and throws on a retryable failure, so the retry posts once", async () => {
    const { store, row } = fakeStore();
    const { api, posts } = fakeApi([
      new PlanewardApiError(503, "Service unavailable"),
    ]);
    await assert.rejects(postLevelUp(context(store, api), levelUp));
    assert.equal(row.announcedLevel, 2);
    assert.equal(row.notifiedLevel, 2, "the retry decides the level-up again");

    // The redelivery's reconcile makes the same decision as the first time.
    const plan = planMemberSync(
      {
        xp: row.xp,
        badgeLevel: 3,
        notifiedLevel: row.notifiedLevel,
        hidden: false,
      },
      DEFAULT_LADDER,
      { notify: true }
    );
    assert.equal(plan.notifyLevel, 3);
    assert.equal(await postLevelUp(context(store, api), levelUp), "posted");
    assert.equal(posts.length, 1);
  });

  it("treats network errors and rate limits as retryable", async () => {
    for (const failure of [
      new TypeError("fetch failed"),
      new PlanewardApiError(429, "Too many API requests. Try again shortly."),
    ]) {
      const { store, row } = fakeStore();
      const { api } = fakeApi([failure]);
      await assert.rejects(postLevelUp(context(store, api), levelUp));
      assert.equal(row.announcedLevel, 2);
    }
  });

  it("keeps the claim and records why on 403, 404 and a missing scope", async () => {
    const restore = quiet();
    try {
      for (const [failure, code] of [
        [
          new PlanewardApiError(403, "This app can't post in that channel."),
          "cannot_send",
        ],
        [new PlanewardApiError(404, "Channel not found."), "channel_not_found"],
        [
          new PlanewardApiError(
            403,
            "Missing scope",
            "COMMUNITY_MESSAGES_WRITE"
          ),
          "missing_scope",
        ],
      ] as const) {
        const { store, row, errors } = fakeStore();
        const { api, posts } = fakeApi([failure]);
        assert.equal(
          await postLevelUp(context(store, api), levelUp),
          "refused"
        );
        assert.equal(row.announcedLevel, 3, "no retry forever");
        assert.equal(row.notifiedLevel, 3);
        assert.deepEqual(errors, [code]);
        // A redelivery doesn't try again.
        assert.equal(
          await postLevelUp(context(store, api), levelUp),
          "duplicate"
        );
        assert.equal(posts.length, 0);
      }
    } finally {
      restore();
    }
  });

  it("clears a recorded error once a message goes through", async () => {
    const { store, errors } = fakeStore();
    const { api } = fakeApi();
    await postLevelUp(context(store, api, { hasError: true }), levelUp);
    assert.deepEqual(errors, [null]);
  });

  it("a higher level claimed first wins over a late lower one", async () => {
    const { store } = fakeStore({ notifiedLevel: 4 });
    const { api, posts } = fakeApi();
    await postLevelUp(context(store, api), {
      level: 4,
      previousNotifiedLevel: 3,
    });
    assert.equal(await postLevelUp(context(store, api), levelUp), "duplicate");
    assert.equal(posts.length, 1);
  });
});

describe("when a level-up message is due", () => {
  const state = { xp: 25, badgeLevel: 2, notifiedLevel: 2, hidden: false };

  it("follows the level-up notification decision", () => {
    assert.equal(
      planMemberSync(state, DEFAULT_LADDER, { notify: true }).notifyLevel,
      3
    );
  });

  it("is never due on restores, resyncs, level-downs or repeats", () => {
    // Restores and ladder re-syncs pass notify: false.
    assert.equal(
      planMemberSync(state, DEFAULT_LADDER, { notify: false }).notifyLevel,
      null
    );
    // Level-down after a staff adjustment.
    assert.equal(
      planMemberSync(
        { ...state, xp: 6, badgeLevel: 3, notifiedLevel: 3 },
        DEFAULT_LADDER,
        { notify: true }
      ).notifyLevel,
      null
    );
    // Reaching a level again.
    assert.equal(
      planMemberSync({ ...state, notifiedLevel: 4 }, DEFAULT_LADDER, {
        notify: true,
      }).notifyLevel,
      null
    );
    // Hidden members.
    assert.equal(
      planMemberSync({ ...state, hidden: true }, DEFAULT_LADDER, {
        notify: true,
      }).notifyLevel,
      null
    );
  });
});
