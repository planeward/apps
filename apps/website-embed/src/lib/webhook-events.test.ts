import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { AppWebhookEnvelope } from "@planeward/sdk/server";

import type { MembershipStatus } from "./codes";
import { dispatchWebhookEvent, type WebhookEventStore } from "./webhook-events";

type Channel = Parameters<WebhookEventStore["upsertChannel"]>[0];

function fakeStore() {
  const channels = new Map<string, Channel>();
  const codes = new Map<string, number>();
  const statuses = new Map<
    string,
    { status: MembershipStatus; eventAt: Date }
  >();
  const key = (a: string, b: string) => `${a}/${b}`;
  const store: WebhookEventStore = {
    async upsertChannel(channel) {
      channels.set(key(channel.installationId, channel.channelId), channel);
    },
    async purgeChannel(installationId, channelId) {
      const k = key(installationId, channelId);
      channels.delete(k);
      const count = codes.get(k) ?? 0;
      codes.delete(k);
      return { codes: count };
    },
    async getMemberStatus(installationId, memberId) {
      return statuses.get(key(installationId, memberId)) ?? null;
    },
    async setMemberStatus(entry) {
      statuses.set(key(entry.installationId, entry.memberId), {
        status: entry.status,
        eventAt: entry.eventAt,
      });
    },
  };
  return { store, channels, codes, statuses };
}

const envelopeBase = {
  installationId: "inst_1",
  workspaceId: "ws_1",
  timestamp: "2026-04-01T10:00:00.000Z",
};

const channelData = {
  installationId: "inst_1",
  workspaceId: "ws_1",
  communityId: "com_1",
  channelId: "chan_1",
  channelName: "AI Script Room",
  categoryId: "cat_1",
};

function membership(
  event: `community.membership.${"granted" | "complimentary" | "suspended" | "resumed" | "revoked"}`,
  timestamp: string,
  memberId = "member_1"
): AppWebhookEnvelope {
  return {
    ...envelopeBase,
    timestamp,
    event,
    data: {
      id: memberId,
      communityId: "com_1",
      customerId: "cus_1",
      source: "SUBSCRIPTION",
      status: "ACTIVE",
    },
  } as AppWebhookEnvelope;
}

describe("dispatchWebhookEvent", () => {
  it("upserts a channel on app.channel_added", async () => {
    const { store, channels } = fakeStore();
    const result = await dispatchWebhookEvent(
      {
        ...envelopeBase,
        event: "app.channel_added",
        data: { ...channelData, addedAt: "2026-04-01T09:00:00.000Z" },
      },
      store
    );
    assert.deepEqual(result, { handled: true, action: "channel_added" });
    assert.deepEqual(channels.get("inst_1/chan_1"), {
      installationId: "inst_1",
      channelId: "chan_1",
      name: "AI Script Room",
      categoryId: "cat_1",
      addedAt: new Date("2026-04-01T09:00:00.000Z"),
    });
  });

  it("purges a channel on app.channel_removed, using the envelope's installation", async () => {
    const { store, channels, codes } = fakeStore();
    await store.upsertChannel({
      installationId: "inst_1",
      channelId: "chan_1",
      name: "x",
      categoryId: null,
      addedAt: new Date(),
    });
    codes.set("inst_1/chan_1", 12);
    codes.set("inst_2/chan_1", 5);
    const result = await dispatchWebhookEvent(
      {
        ...envelopeBase,
        event: "app.channel_removed",
        data: {
          ...channelData,
          installationId: "inst_2",
          removedAt: "2026-04-01T10:00:00.000Z",
        },
      },
      store
    );
    assert.ok(result.handled);
    assert.equal(channels.size, 0);
    assert.equal(codes.get("inst_2/chan_1"), 5);
    assert.equal(codes.has("inst_1/chan_1"), false);
  });

  it("maps membership events to a status", async () => {
    const cases = [
      ["community.membership.revoked", "REVOKED"],
      ["community.membership.suspended", "SUSPENDED"],
      ["community.membership.granted", "ACTIVE"],
      ["community.membership.complimentary", "ACTIVE"],
      ["community.membership.resumed", "ACTIVE"],
    ] as const;
    for (const [event, status] of cases) {
      const { store, statuses } = fakeStore();
      await dispatchWebhookEvent(
        membership(event, envelopeBase.timestamp),
        store
      );
      assert.deepEqual(statuses.get("inst_1/member_1"), {
        status,
        eventAt: new Date(envelopeBase.timestamp),
      });
    }
  });

  it("ignores a membership event older than the stored one", async () => {
    const { store, statuses } = fakeStore();
    await dispatchWebhookEvent(
      membership("community.membership.revoked", "2026-04-01T12:00:00Z"),
      store
    );
    const late = await dispatchWebhookEvent(
      membership("community.membership.granted", "2026-04-01T11:00:00Z"),
      store
    );
    assert.deepEqual(late, { handled: true, action: "membership_stale" });
    assert.equal(statuses.get("inst_1/member_1")?.status, "REVOKED");

    await dispatchWebhookEvent(
      membership("community.membership.resumed", "2026-04-01T13:00:00Z"),
      store
    );
    assert.equal(statuses.get("inst_1/member_1")?.status, "ACTIVE");
  });

  it("leaves other events alone", async () => {
    const { store } = fakeStore();
    const result = await dispatchWebhookEvent(
      {
        ...envelopeBase,
        event: "app.installed",
        data: {
          installationId: "inst_1",
          workspaceId: "ws_1",
          workspaceName: "W",
          grantedPermissions: [],
          installedAt: envelopeBase.timestamp,
        },
      },
      store
    );
    assert.deepEqual(result, { handled: false });
  });
});
