import { PlanewardApiError, type PlanewardClient } from "@planeward/sdk/server";

import {
  announceChannel,
  announceErrorCode,
  renderAnnouncement,
  type AnnounceErrorCode,
  type AnnounceSettings,
} from "./announce";
import type { Ladder } from "./ladder";

/** The Planeward calls a level-up message needs (`COMMUNITY_MESSAGES_WRITE`). */
export type AnnounceApi = {
  community: {
    messages: Pick<PlanewardClient["community"]["messages"], "create">;
    members: Pick<PlanewardClient["community"]["members"], "get">;
  };
};

/**
 * A genuine level-up: the level the member was just notified of (the
 * notification decision in `planMemberSync`), and the notified level before.
 */
export type LevelUp = { level: number; previousNotifiedLevel: number };

/** One member's level-up message state, in the app's database. */
export type AnnounceStore = {
  /**
   * Conditional claim (`announced_level = level where announced_level <
   * level` and the member isn't hidden), committed before posting. The
   * member's XP and name, or null when the level was already claimed.
   */
  claim: (level: number) => Promise<{
    xp: number;
    displayName: string | null;
  } | null>;
  /**
   * Undo a claim, and the notified level with it, so Planeward's retry of
   * the webhook decides the level-up again and posts it once.
   */
  release: (levelUp: LevelUp) => Promise<void>;
  /** Keep the reason on the dashboard until a message goes through. */
  recordError: (code: AnnounceErrorCode) => Promise<void>;
  clearError: () => Promise<void>;
};

export type AnnounceContext = {
  installationId: string;
  memberId: string;
  settings: AnnounceSettings;
  ladder: Ladder;
  api: AnnounceApi;
  store: AnnounceStore;
  /** An error is recorded, so a successful post should clear it. */
  hasError: boolean;
};

export type PostLevelUpResult =
  /** No message due: off, no channel, below "from level", or empty. */
  | "skipped"
  /** Already claimed: a redelivery, or a higher level got there first. */
  | "duplicate"
  | "posted"
  /** Planeward refused for good (403, 404, 400 or a missing scope). */
  | "refused";

async function memberName(ctx: AnnounceContext): Promise<string> {
  try {
    const { data } = await ctx.api.community.members.get(ctx.memberId);
    return data.displayName;
  } catch (error) {
    // No COMMUNITY_MEMBERS_READ, or the member is gone: post without a name.
    if (error instanceof PlanewardApiError) return "A member";
    throw error;
  }
}

/**
 * Post the chat message for a genuine level-up, once. The level is claimed
 * first, so a redelivered webhook posts nothing. A refusal that a retry
 * can't fix (403, 404, 400, a missing scope) keeps the claim, logs a warning
 * and records the reason for the dashboard. Any other failure releases the
 * claim and throws, so Planeward's retry of the webhook posts it.
 */
export async function postLevelUp(
  ctx: AnnounceContext,
  levelUp: LevelUp
): Promise<PostLevelUpResult> {
  const channelId = announceChannel(ctx.settings, levelUp.level);
  if (!channelId) return "skipped";
  const claimed = await ctx.store.claim(levelUp.level);
  if (!claimed) return "duplicate";

  try {
    const body = renderAnnouncement({
      template: ctx.settings.template,
      ladder: ctx.ladder,
      level: levelUp.level,
      member: {
        id: ctx.memberId,
        name: claimed.displayName ?? (await memberName(ctx)),
        xp: claimed.xp,
      },
      mention: ctx.settings.mention,
    });
    if (!body) return "skipped";
    await ctx.api.community.messages.create(channelId, { body });
  } catch (error) {
    const code =
      error instanceof PlanewardApiError ? announceErrorCode(error) : null;
    if (!code) {
      await ctx.store.release(levelUp);
      throw error;
    }
    console.warn(
      `[leveling] installation ${ctx.installationId} can't post level-up messages in ${channelId}: ${code} (${error instanceof Error ? error.message : String(error)}).`
    );
    await ctx.store.recordError(code);
    return "refused";
  }

  if (ctx.hasError) await ctx.store.clearError();
  return "posted";
}
