import { and, asc, desc, eq, gt, gte, isNull, sql } from "drizzle-orm";

import { getDb, members, xpEntries } from "@/db";

import { levelForXp, type Ladder } from "./levels/ladder";
import { rankRows } from "./levels/rank";
import { planewardForInstallation } from "./planeward";
import type {
  LeaderboardJson,
  LeaderboardPeriod,
  LeaderboardRowJson,
} from "./types";

export const LEADERBOARD_SIZE = 20;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

type RawRow = {
  memberId: string;
  displayName: string | null;
  xp: number;
  score: number;
};

/**
 * Names for members only seen through events that carry none (courses,
 * events): fetched once from the API (COMMUNITY_MEMBERS_READ) and stored.
 */
async function fillNames(
  installationId: string,
  rows: RawRow[]
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const missing = rows.filter((row) => !row.displayName);
  for (const row of rows) {
    if (row.displayName) names.set(row.memberId, row.displayName);
  }
  if (missing.length === 0) return names;
  const api = planewardForInstallation(installationId);
  await Promise.all(
    missing.map(async (row) => {
      try {
        const { data } = await api.community.members.get(row.memberId);
        names.set(row.memberId, data.displayName);
        await getDb()
          .update(members)
          .set({ displayName: data.displayName })
          .where(
            and(
              eq(members.installationId, installationId),
              eq(members.memberId, row.memberId)
            )
          );
      } catch {
        // No scope, or the member left: show a placeholder.
      }
    })
  );
  return names;
}

function visibleMember(installationId: string) {
  return and(
    eq(members.installationId, installationId),
    isNull(members.hiddenAt)
  );
}

async function allTimeRows(installationId: string): Promise<RawRow[]> {
  const rows = await getDb()
    .select({
      memberId: members.memberId,
      displayName: members.displayName,
      xp: members.xp,
    })
    .from(members)
    .where(and(visibleMember(installationId), gt(members.xp, 0)))
    .orderBy(desc(members.xp), asc(members.memberId))
    .limit(LEADERBOARD_SIZE);
  return rows.map((row) => ({ ...row, score: row.xp }));
}

function recentSum() {
  return sql<number>`sum(${xpEntries.amount})::int`;
}

function recentQuery(installationId: string, since: Date, memberId?: string) {
  return getDb()
    .select({
      memberId: members.memberId,
      displayName: members.displayName,
      xp: members.xp,
      score: recentSum(),
    })
    .from(xpEntries)
    .innerJoin(
      members,
      and(
        eq(members.installationId, xpEntries.installationId),
        eq(members.memberId, xpEntries.memberId)
      )
    )
    .where(
      and(
        visibleMember(installationId),
        memberId ? eq(members.memberId, memberId) : undefined,
        isNull(xpEntries.reversedAt),
        gte(xpEntries.occurredAt, since)
      )
    )
    .groupBy(members.memberId, members.displayName, members.xp);
}

async function recentRows(
  installationId: string,
  since: Date
): Promise<RawRow[]> {
  return recentQuery(installationId, since)
    .having(sql`sum(${xpEntries.amount}) > 0`)
    .orderBy(desc(recentSum()), asc(members.memberId))
    .limit(LEADERBOARD_SIZE);
}

/** The viewer's own placing when they're outside the top rows. */
async function viewerRow(
  installationId: string,
  memberId: string,
  period: LeaderboardPeriod,
  since: Date
): Promise<(RawRow & { rank: number }) | null> {
  const db = getDb();
  if (period === "all") {
    const [row] = await db
      .select({
        memberId: members.memberId,
        displayName: members.displayName,
        xp: members.xp,
      })
      .from(members)
      .where(and(visibleMember(installationId), eq(members.memberId, memberId)))
      .limit(1);
    if (!row || row.xp <= 0) return null;
    const [ahead] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(members)
      .where(and(visibleMember(installationId), gt(members.xp, row.xp)));
    return { ...row, score: row.xp, rank: (ahead?.count ?? 0) + 1 };
  }
  const [row] = await recentQuery(installationId, since, memberId);
  if (!row || row.score <= 0) return null;
  const ahead = recentQuery(installationId, since)
    .having(sql`sum(${xpEntries.amount}) > ${row.score}`)
    .as("ahead");
  const [count] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(ahead);
  return { ...row, rank: (count?.count ?? 0) + 1 };
}

export async function leaderboard(
  installationId: string,
  ladder: Ladder,
  period: LeaderboardPeriod,
  viewerMemberId: string | null
): Promise<LeaderboardJson> {
  const since = new Date(Date.now() - THIRTY_DAYS_MS);
  const raw =
    period === "all"
      ? await allTimeRows(installationId)
      : await recentRows(installationId, since);
  const ranked = rankRows(raw);
  const inTop = viewerMemberId
    ? ranked.some((row) => row.memberId === viewerMemberId)
    : true;
  const mine =
    viewerMemberId && !inTop
      ? await viewerRow(installationId, viewerMemberId, period, since)
      : null;
  const names = await fillNames(installationId, mine ? [...raw, mine] : raw);

  const toJson = (row: RawRow & { rank: number }): LeaderboardRowJson => {
    const level = levelForXp(ladder, row.xp);
    return {
      rank: row.rank,
      memberId: row.memberId,
      name: names.get(row.memberId) ?? "Member",
      xp: row.score,
      level,
      levelName: ladder[level - 1]?.name ?? "",
    };
  };

  return {
    period,
    rows: ranked.map(toJson),
    me: mine ? toJson(mine) : null,
  };
}

/** XP earned since 30 days ago, from active ledger entries. */
export async function recentXp(
  installationId: string,
  memberId: string
): Promise<number> {
  const [row] = await getDb()
    .select({ total: sql<number>`coalesce(sum(${xpEntries.amount}), 0)::int` })
    .from(xpEntries)
    .where(
      and(
        eq(xpEntries.installationId, installationId),
        eq(xpEntries.memberId, memberId),
        isNull(xpEntries.reversedAt),
        gte(xpEntries.occurredAt, new Date(Date.now() - THIRTY_DAYS_MS))
      )
    );
  return row?.total ?? 0;
}
