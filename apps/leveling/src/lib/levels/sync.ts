import {
  badgeFingerprint,
  levelBadge,
  levelForXp,
  type Ladder,
} from "./ladder";

/** Members re-badged per `/api/dashboard/sync` call: at most 2 API calls each. */
export const SYNC_BATCH_SIZE = 25;

export type MemberLevelState = {
  xp: number;
  /** Level whose badge the member holds, as far as the app knows. */
  badgeLevel: number | null;
  /** Highest level the member was told about (or reached silently). */
  notifiedLevel: number;
  /** Revoked or suspended: no badge, off the leaderboard. */
  hidden: boolean;
};

export type MemberSyncPlan = {
  /** The badge the member should hold, null when hidden. */
  targetLevel: number | null;
  award: number | null;
  revoke: number | null;
  /** Send a "you reached level N" notification. */
  notifyLevel: number | null;
  nextNotifiedLevel: number;
};

/**
 * What to change for one member so they hold exactly one level badge, the
 * one for their XP. `notify` is true for XP changes; ladder re-syncs and
 * membership restores pass false, so they stay silent and count as notified.
 * Level 1 and levelling down never notify, and a level is announced once.
 */
export function planMemberSync(
  state: MemberLevelState,
  ladder: Ladder,
  { notify }: { notify: boolean }
): MemberSyncPlan {
  const targetLevel = state.hidden ? null : levelForXp(ladder, state.xp);
  const award =
    targetLevel !== null && targetLevel !== state.badgeLevel
      ? targetLevel
      : null;
  const revoke =
    state.badgeLevel !== null && state.badgeLevel !== targetLevel
      ? state.badgeLevel
      : null;
  const isNew = targetLevel !== null && targetLevel > state.notifiedLevel;
  return {
    targetLevel,
    award,
    revoke,
    notifyLevel: notify && isNew && targetLevel > 1 ? targetLevel : null,
    nextNotifiedLevel: isNew ? targetLevel : state.notifiedLevel,
  };
}

export type StoredLevelBadge = {
  level: number;
  badgeId: string;
  fingerprint: string;
};

/**
 * Badge definitions to fix after a ladder edit: created level badges whose
 * name, color or description changed are upserted (holders see the new name
 * at once), and badges for levels past the end of the ladder are deleted,
 * which also removes every award of them. Badges nobody holds yet are
 * created lazily, on first award.
 */
export function planBadgeDefinitions(
  ladder: Ladder,
  stored: StoredLevelBadge[]
): { upsert: number[]; remove: StoredLevelBadge[] } {
  const upsert: number[] = [];
  const remove: StoredLevelBadge[] = [];
  for (const badge of [...stored].sort((a, b) => a.level - b.level)) {
    if (badge.level > ladder.length) {
      remove.push(badge);
    } else if (
      badge.fingerprint !== badgeFingerprint(levelBadge(ladder, badge.level))
    ) {
      upsert.push(badge.level);
    }
  }
  return { upsert, remove };
}

/** Body of the notification for reaching a level. */
export function levelUpMessage(ladder: Ladder, level: number): string {
  const rung = ladder[level - 1];
  const name = rung ? `: ${rung.name}` : "";
  return `You reached level ${level}${name}. Keep it up!`;
}

/** Where the notification opens the app; it only switches on fixed copy. */
export const LEVEL_UP_HREF = "/experience?celebrate=level";

/** Retry-safe notification key: Planeward drops a repeat within 24 hours. */
export function levelUpNotificationKey(level: number): string {
  return `level-${level}`;
}
