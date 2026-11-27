import type { AppWebhookEnvelope } from "@planeward/sdk/server";

import { shouldApplyMembership, type MembershipStatus } from "./codes";

/** Storage the webhook dispatcher writes to; the app backs it with Postgres. */
export type WebhookEventStore = {
  upsertChannel(channel: {
    installationId: string;
    channelId: string;
    name: string;
    categoryId: string | null;
    addedAt: Date;
  }): Promise<void>;
  /** Delete a channel's codes, config and channel row. */
  purgeChannel(
    installationId: string,
    channelId: string
  ): Promise<{ codes: number }>;
  getMemberStatus(
    installationId: string,
    memberId: string
  ): Promise<{ status: MembershipStatus; eventAt: Date } | null>;
  /** Write the status unless a newer event is already stored. */
  setMemberStatus(entry: {
    installationId: string;
    memberId: string;
    status: MembershipStatus;
    eventAt: Date;
  }): Promise<void>;
};

const MEMBERSHIP_STATUS: Partial<
  Record<AppWebhookEnvelope["event"], MembershipStatus>
> = {
  "community.membership.granted": "ACTIVE",
  "community.membership.complimentary": "ACTIVE",
  "community.membership.resumed": "ACTIVE",
  "community.membership.suspended": "SUSPENDED",
  "community.membership.revoked": "REVOKED",
};

export type DispatchResult =
  { handled: false } | { handled: true; action: string };

/**
 * Apply one verified webhook. Ids come from the signed envelope. A lapsed
 * membership only hides the member's code (staff see it as Lapsed); it is
 * never revoked automatically, so a resumed membership shows it again.
 */
export async function dispatchWebhookEvent(
  envelope: AppWebhookEnvelope,
  store: WebhookEventStore
): Promise<DispatchResult> {
  const { installationId } = envelope;

  switch (envelope.event) {
    case "app.channel_added": {
      const { data } = envelope;
      await store.upsertChannel({
        installationId,
        channelId: data.channelId,
        name: data.channelName,
        categoryId: data.categoryId,
        addedAt: new Date(data.addedAt),
      });
      return { handled: true, action: "channel_added" };
    }
    case "app.channel_removed": {
      const removed = await store.purgeChannel(
        installationId,
        envelope.data.channelId
      );
      return {
        handled: true,
        action: `channel_removed (${removed.codes} codes deleted)`,
      };
    }
    case "community.membership.granted":
    case "community.membership.complimentary":
    case "community.membership.resumed":
    case "community.membership.suspended":
    case "community.membership.revoked": {
      const status = MEMBERSHIP_STATUS[envelope.event]!;
      const memberId = envelope.data.id;
      const eventAt = new Date(envelope.timestamp);
      const stored = await store.getMemberStatus(installationId, memberId);
      if (!shouldApplyMembership(stored, eventAt)) {
        return { handled: true, action: "membership_stale" };
      }
      await store.setMemberStatus({
        installationId,
        memberId,
        status,
        eventAt,
      });
      return { handled: true, action: `membership_${status.toLowerCase()}` };
    }
    default:
      return { handled: false };
  }
}
