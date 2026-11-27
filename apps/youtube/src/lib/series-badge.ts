import {
  PlanewardApiError,
  type CommunityBadgeWrite,
  type PlanewardClient,
} from "@planeward/sdk/server";

/** Where the completion notification opens the app. */
export const SERIES_CELEBRATE_HREF = "/experience?celebrate=series";

const BADGE_KEY_MAX = 48;
const BADGE_NAME_MAX = 40;

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/** `series-<channelId>`, as a badge key: a lowercase slug of at most 48. */
export function seriesBadgeKey(channelId: string): string {
  const slug = channelId.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  return `series-${slug}`.slice(0, BADGE_KEY_MAX).replace(/-+$/, "");
}

export function seriesBadge(
  channelId: string,
  seriesTitle: string
): CommunityBadgeWrite {
  return {
    key: seriesBadgeKey(channelId),
    name: truncate(seriesTitle.trim() || "Video series", BADGE_NAME_MAX),
    color: "#dc2626",
    description: truncate(`Watched every video in “${seriesTitle}”.`, 200),
  };
}

export type CompletionKey = {
  installationId: string;
  channelId: string;
  viewerKind: "member" | "staff";
  viewerId: string;
};

/** Storage for `series_completions`. The app backs it with its database. */
export type CompletionStore = {
  /** Insert the completion row. True only for the call that inserted it. */
  claimCompletion: (key: CompletionKey) => Promise<boolean>;
  /** Delete it again so the next progress report retries the award. */
  releaseCompletion: (key: CompletionKey) => Promise<void>;
  markBadgeAwarded: (key: CompletionKey) => Promise<void>;
};

/** The badge (`COMMUNITY_BADGES_WRITE`) and notification calls it needs. */
export type BadgeApi = {
  community: {
    notifications: Pick<PlanewardClient["community"]["notifications"], "send">;
    badges: Pick<PlanewardClient["community"]["badges"], "upsert">;
    members: {
      badges: Pick<PlanewardClient["community"]["members"]["badges"], "award">;
    };
  };
};

export type SeriesCompletionInput = {
  key: CompletionKey;
  seriesTitle: string;
  /** The series' "completion badge" toggle. */
  awardBadge: boolean;
};

function skippedForScope(error: unknown, what: string, key: CompletionKey) {
  if (error instanceof PlanewardApiError && error.missingScope) {
    console.warn(
      `[youtube] installation ${key.installationId} did not grant ${error.missingScope}; skipping the ${what}.`
    );
    return true;
  }
  return false;
}

/**
 * Record a finished series and, for members, award the `series-<channelId>`
 * badge and send one notification. Only the call that inserts the
 * completion row awards, so concurrent reports can't double up. Retry-safe:
 * the badge upsert and award are idempotent, the notification's `key` makes
 * a repeat a no-op, and an unexpected failure releases the row and rethrows
 * so the next progress report finishes the job. A missing scope logs a
 * warning instead, since retrying can't fix it.
 *
 * Staff watching in the channel aren't community members, so they get the
 * completion but no badge.
 */
export async function recordSeriesCompletion(
  { key, seriesTitle, awardBadge }: SeriesCompletionInput,
  deps: {
    store: CompletionStore;
    planeward: (installationId: string) => BadgeApi;
  }
): Promise<{ justCompleted: boolean }> {
  const { store } = deps;
  if (!(await store.claimCompletion(key))) return { justCompleted: false };
  if (!awardBadge || key.viewerKind !== "member") {
    return { justCompleted: true };
  }

  const pw = deps.planeward(key.installationId);
  try {
    try {
      const { data: badge } = await pw.community.badges.upsert(
        seriesBadge(key.channelId, seriesTitle)
      );
      await pw.community.members.badges.award(key.viewerId, badge.id);
    } catch (error) {
      if (skippedForScope(error, "badge", key)) return { justCompleted: true };
      throw error;
    }
    try {
      await pw.community.notifications.send({
        memberIds: [key.viewerId],
        body: truncate(
          `You finished “${seriesTitle}” and earned a badge. Nice work!`,
          280
        ),
        href: SERIES_CELEBRATE_HREF,
        key: `${seriesBadgeKey(key.channelId)}-complete`,
      });
    } catch (error) {
      // The badge is awarded; the notification is a nice-to-have.
      if (!skippedForScope(error, "notification", key)) throw error;
    }
    await store.markBadgeAwarded(key);
  } catch (error) {
    await store.releaseCompletion(key);
    throw error;
  }
  return { justCompleted: true };
}
