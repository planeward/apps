import { PlanewardApiError, type PlanewardClient } from "@planeward/sdk/server";

import { badgeFingerprint, levelBadge, type Ladder } from "./ladder";
import {
  LEVEL_UP_HREF,
  levelUpMessage,
  levelUpNotificationKey,
  planBadgeDefinitions,
  planMemberSync,
  type MemberLevelState,
  type StoredLevelBadge,
} from "./sync";

/** The Planeward calls levels need (`COMMUNITY_BADGES_WRITE`, `COMMUNITY_NOTIFICATIONS_WRITE`). */
export type LevelApi = {
  community: {
    badges: Pick<PlanewardClient["community"]["badges"], "upsert" | "delete">;
    members: {
      badges: Pick<
        PlanewardClient["community"]["members"]["badges"],
        "award" | "revoke"
      >;
    };
    notifications: Pick<PlanewardClient["community"]["notifications"], "send">;
  };
};

/** Badge ids per level for one installation, in the app's database. */
export type LevelBadgeStore = {
  list: () => Promise<StoredLevelBadge[]>;
  save: (badge: StoredLevelBadge) => Promise<void>;
  remove: (level: number) => Promise<void>;
};

export type LevelContext = {
  installationId: string;
  ladder: Ladder;
  api: LevelApi;
  badges: LevelBadgeStore;
};

function missingScope(error: unknown): string | null {
  return error instanceof PlanewardApiError && error.missingScope
    ? error.missingScope
    : null;
}

function isNotFound(error: unknown): boolean {
  return error instanceof PlanewardApiError && error.status === 404;
}

/** The badge id for a level, upserting the badge when it is new or stale. */
async function ensureLevelBadge(
  ctx: LevelContext,
  stored: StoredLevelBadge[],
  level: number
): Promise<string> {
  const write = levelBadge(ctx.ladder, level);
  const fingerprint = badgeFingerprint(write);
  const existing = stored.find((badge) => badge.level === level);
  if (existing && existing.fingerprint === fingerprint) return existing.badgeId;
  const { data } = await ctx.api.community.badges.upsert(write);
  const saved = { level, badgeId: data.id, fingerprint };
  await ctx.badges.save(saved);
  return data.id;
}

export type ReconcileResult = {
  badgeLevel: number | null;
  notifiedLevel: number;
  /** The level announced in this call, if any. */
  notified: number | null;
  /**
   * The genuine level-up decided in this call (`plan.notifyLevel`), sent or
   * not: what a level-up chat message follows.
   */
  levelUp: number | null;
};

/**
 * Give the member the one badge for their level (award the new one first, so
 * they're never without one, then revoke the old one) and announce a new
 * level. Retry-safe: award and revoke are idempotent, the notification key
 * makes a repeat a no-op, and the caller stores the result only after this
 * returns, so a throw (Planeward retries the webhook) redoes it. A missing
 * scope logs a warning instead of throwing: retrying can't fix it.
 */
export async function reconcileMember(
  ctx: LevelContext,
  memberId: string,
  state: MemberLevelState,
  { notify }: { notify: boolean }
): Promise<ReconcileResult> {
  const plan = planMemberSync(state, ctx.ladder, { notify });
  let badgeLevel = state.badgeLevel;

  if (plan.award !== null || plan.revoke !== null) {
    try {
      const stored = await ctx.badges.list();
      if (plan.award !== null) {
        const badgeId = await ensureLevelBadge(ctx, stored, plan.award);
        await ctx.api.community.members.badges.award(memberId, badgeId);
      }
      const old =
        plan.revoke === null
          ? undefined
          : stored.find((badge) => badge.level === plan.revoke);
      if (old) {
        try {
          await ctx.api.community.members.badges.revoke(memberId, old.badgeId);
        } catch (error) {
          // The badge was deleted (its level left the ladder): nothing held.
          if (!isNotFound(error)) throw error;
        }
      }
      badgeLevel = plan.targetLevel;
    } catch (error) {
      const scope = missingScope(error);
      if (!scope) throw error;
      console.warn(
        `[leveling] installation ${ctx.installationId} did not grant ${scope}; skipping level badges.`
      );
    }
  }

  let notified: number | null = null;
  if (plan.notifyLevel !== null) {
    try {
      await ctx.api.community.notifications.send({
        memberIds: [memberId],
        body: levelUpMessage(ctx.ladder, plan.notifyLevel),
        href: LEVEL_UP_HREF,
        key: levelUpNotificationKey(plan.notifyLevel),
      });
      notified = plan.notifyLevel;
    } catch (error) {
      const scope = missingScope(error);
      if (!scope) throw error;
      // The badge is what counts; the notification is a nice-to-have.
      console.warn(
        `[leveling] installation ${ctx.installationId} did not grant ${scope}; skipping the level-up notification.`
      );
    }
  }

  return {
    badgeLevel,
    notifiedLevel: plan.nextNotifiedLevel,
    notified,
    levelUp: plan.notifyLevel,
  };
}

/**
 * After a ladder edit: rename or recolor created level badges, and delete
 * the badges of levels that are gone (which removes their awards). At most
 * 20 upserts plus the deletions. `blocked` is true when the badge scope is
 * missing, so the caller moves on instead of retrying.
 */
export async function syncBadgeDefinitions(ctx: LevelContext): Promise<{
  upserted: number;
  removed: number;
  blocked: boolean;
}> {
  const stored = await ctx.badges.list();
  const plan = planBadgeDefinitions(ctx.ladder, stored);
  let upserted = 0;
  let removed = 0;
  let blocked = false;
  try {
    for (const level of plan.upsert) {
      await ensureLevelBadge(ctx, stored, level);
      upserted += 1;
    }
    for (const badge of plan.remove) {
      try {
        await ctx.api.community.badges.delete(badge.badgeId);
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
      await ctx.badges.remove(badge.level);
      removed += 1;
    }
  } catch (error) {
    const scope = missingScope(error);
    if (!scope) throw error;
    blocked = true;
    console.warn(
      `[leveling] installation ${ctx.installationId} did not grant ${scope}; skipping badge definitions.`
    );
  }
  return { upserted, removed, blocked };
}

/** True when the stored badges need `syncBadgeDefinitions`. */
export function badgeDefinitionsPending(
  ladder: Ladder,
  stored: StoredLevelBadge[]
): boolean {
  const plan = planBadgeDefinitions(ladder, stored);
  return plan.upsert.length > 0 || plan.remove.length > 0;
}
