import { and, asc, eq, gte, inArray, isNull, like, lt, sql } from "drizzle-orm";

import {
  getDb,
  levelBadges,
  levelSettings,
  members,
  messages,
  xpEntries,
  type Database,
} from "@/db";

import {
  badgeDefinitionsPending,
  reconcileMember,
  syncBadgeDefinitions,
  type LevelBadgeStore,
  type LevelContext,
} from "./levels/badges";
import { DEFAULT_LADDER, parseLadder, type Ladder } from "./levels/ladder";
import { SYNC_BATCH_SIZE } from "./levels/sync";
import {
  capChatXp,
  CHAT_SOURCES,
  DEFAULT_RULES,
  parseRules,
  planAward,
  planReverse,
  planSet,
  utcDay,
  xpKeys,
  type LedgerPlan,
  type XpDecision,
  type XpRules,
  type XpSource,
} from "./levels/xp";
import { planewardForInstallation } from "./planeward";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Executor = Database | Tx;

export type Settings = { ladder: Ladder; rules: XpRules; version: number };

export async function getSettings(
  db: Executor,
  installationId: string
): Promise<Settings> {
  const [row] = await db
    .select()
    .from(levelSettings)
    .where(eq(levelSettings.installationId, installationId))
    .limit(1);
  if (!row) {
    return { ladder: DEFAULT_LADDER, rules: DEFAULT_RULES, version: 0 };
  }
  return {
    ladder: parseLadder(row.ladder),
    rules: parseRules(row.rules),
    version: row.ladderVersion,
  };
}

/**
 * Saves the ladder and/or rules. A changed ladder bumps the version, which
 * marks every member for a badge re-check (`/api/dashboard/sync`).
 */
export async function saveSettings(
  installationId: string,
  next: { ladder?: Ladder; rules?: XpRules }
): Promise<Settings> {
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`settings:${installationId}`}, 0))`
    );
    const current = await getSettings(tx, installationId);
    const ladder = next.ladder ?? current.ladder;
    const rules = next.rules ?? current.rules;
    const changed =
      next.ladder !== undefined &&
      JSON.stringify(next.ladder) !== JSON.stringify(current.ladder);
    const version = changed ? current.version + 1 : current.version;
    await tx
      .insert(levelSettings)
      .values({ installationId, ladder, rules, ladderVersion: version })
      .onConflictDoUpdate({
        target: levelSettings.installationId,
        set: { ladder, rules, ladderVersion: version, updatedAt: new Date() },
      });
    return { ladder, rules, version };
  });
}

/** Serializes everything that changes one member's XP or badge. */
async function withMemberLock<T>(
  installationId: string,
  memberId: string,
  run: (tx: Tx) => Promise<T>
): Promise<T> {
  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`member:${installationId}:${memberId}`}, 0))`
    );
    return run(tx);
  });
}

function badgeStore(db: Executor, installationId: string): LevelBadgeStore {
  return {
    async list() {
      return db
        .select({
          level: levelBadges.level,
          badgeId: levelBadges.badgeId,
          fingerprint: levelBadges.fingerprint,
        })
        .from(levelBadges)
        .where(eq(levelBadges.installationId, installationId));
    },
    async save(badge) {
      await db
        .insert(levelBadges)
        .values({ installationId, ...badge })
        .onConflictDoUpdate({
          target: [levelBadges.installationId, levelBadges.level],
          set: {
            badgeId: badge.badgeId,
            fingerprint: badge.fingerprint,
            updatedAt: new Date(),
          },
        });
    },
    async remove(level) {
      await db
        .delete(levelBadges)
        .where(
          and(
            eq(levelBadges.installationId, installationId),
            eq(levelBadges.level, level)
          )
        );
    },
  };
}

function levelContext(
  db: Executor,
  installationId: string,
  ladder: Ladder
): LevelContext {
  return {
    installationId,
    ladder,
    // The installation comes from a verified token or a signed webhook.
    api: planewardForInstallation(installationId),
    badges: badgeStore(db, installationId),
  };
}

const memberKey = (installationId: string, memberId: string) =>
  and(
    eq(members.installationId, installationId),
    eq(members.memberId, memberId)
  );

/**
 * Bring the member's badge in line with their XP inside the member lock, and
 * store the outcome. A throw rolls the whole transaction back (ledger change
 * included) so Planeward's retry starts clean.
 */
async function reconcileInTx(
  tx: Tx,
  installationId: string,
  memberId: string,
  settings: Settings,
  { notify }: { notify: boolean }
): Promise<number | null> {
  const [row] = await tx
    .select()
    .from(members)
    .where(memberKey(installationId, memberId))
    .limit(1);
  if (!row) return null;
  const result = await reconcileMember(
    levelContext(tx, installationId, settings.ladder),
    memberId,
    {
      xp: row.xp,
      badgeLevel: row.badgeLevel,
      notifiedLevel: row.notifiedLevel,
      hidden: row.hiddenAt !== null,
    },
    { notify }
  );
  await tx
    .update(members)
    .set({
      badgeLevel: result.badgeLevel,
      notifiedLevel: result.notifiedLevel,
      syncedVersion: settings.version,
      updatedAt: new Date(),
    })
    .where(memberKey(installationId, memberId));
  return result.notified;
}

async function chatXpOn(
  tx: Tx,
  installationId: string,
  memberId: string,
  at: Date
): Promise<number> {
  const { start, end } = utcDay(at);
  const [row] = await tx
    .select({ total: sql<number>`coalesce(sum(${xpEntries.amount}), 0)::int` })
    .from(xpEntries)
    .where(
      and(
        eq(xpEntries.installationId, installationId),
        eq(xpEntries.memberId, memberId),
        inArray(xpEntries.source, [...CHAT_SOURCES]),
        isNull(xpEntries.reversedAt),
        gte(xpEntries.occurredAt, start),
        lt(xpEntries.occurredAt, end)
      )
    );
  return row?.total ?? 0;
}

async function entryState(tx: Tx, installationId: string, key: string) {
  const [row] = await tx
    .select({
      id: xpEntries.id,
      amount: xpEntries.amount,
      reversedAt: xpEntries.reversedAt,
    })
    .from(xpEntries)
    .where(
      and(eq(xpEntries.installationId, installationId), eq(xpEntries.key, key))
    )
    .limit(1);
  return row
    ? { id: row.id, amount: row.amount, reversed: row.reversedAt !== null }
    : null;
}

/** Applies one ledger plan; returns how far the member's total moved. */
async function applyPlan(
  tx: Tx,
  entry: {
    installationId: string;
    memberId: string;
    key: string;
    source: XpSource;
    occurredAt: Date;
    reason?: string;
    actorName?: string;
  },
  plan: LedgerPlan
): Promise<number> {
  const where = and(
    eq(xpEntries.installationId, entry.installationId),
    eq(xpEntries.key, entry.key)
  );
  switch (plan.action) {
    case "none":
      return 0;
    case "insert":
      await tx.insert(xpEntries).values({ ...entry, amount: plan.amount });
      return plan.delta;
    case "restore":
    case "update":
      await tx
        .update(xpEntries)
        .set({ amount: plan.amount, reversedAt: null })
        .where(where);
      return plan.delta;
    case "reverse":
      await tx.update(xpEntries).set({ reversedAt: new Date() }).where(where);
      return plan.delta;
  }
}

async function addToMember(
  tx: Tx,
  installationId: string,
  memberId: string,
  delta: number,
  displayName?: string
) {
  await tx
    .insert(members)
    .values({ installationId, memberId, xp: delta, displayName })
    .onConflictDoUpdate({
      target: [members.installationId, members.memberId],
      set: {
        xp: sql`${members.xp} + ${delta}`,
        ...(displayName ? { displayName } : {}),
        updatedAt: new Date(),
      },
    });
}

/**
 * Applies a webhook's XP decision: ledger, member total and badge, in one
 * transaction under the member lock. Redeliveries are no-ops on the ledger
 * (unique key) and finish any badge work a failed attempt left undone.
 */
export async function applyXpDecision(
  installationId: string,
  decision: XpDecision,
  { displayName }: { displayName?: string } = {}
): Promise<void> {
  const db = getDb();

  let memberId: string;
  if (decision.kind === "award-author") {
    const [message] = await db
      .select({ memberId: messages.memberId })
      .from(messages)
      .where(
        and(
          eq(messages.installationId, installationId),
          eq(messages.messageId, decision.messageId)
        )
      )
      .limit(1);
    // A message from before the install, or a member reacting to their own.
    if (!message || message.memberId === decision.reactorId) return;
    memberId = message.memberId;
  } else if (decision.memberId) {
    memberId = decision.memberId;
  } else {
    const [entry] = await db
      .select({ memberId: xpEntries.memberId })
      .from(xpEntries)
      .where(
        and(
          eq(xpEntries.installationId, installationId),
          eq(xpEntries.key, decision.key)
        )
      )
      .limit(1);
    if (!entry) return;
    memberId = entry.memberId;
  }

  await withMemberLock(installationId, memberId, async (tx) => {
    const settings = await getSettings(tx, installationId);
    let delta = 0;

    if (decision.kind === "reverse") {
      const keys = [decision.key];
      if (decision.prefix) {
        const related = await tx
          .select({ key: xpEntries.key })
          .from(xpEntries)
          .where(
            and(
              eq(xpEntries.installationId, installationId),
              eq(xpEntries.memberId, memberId),
              like(xpEntries.key, `${decision.prefix}%`),
              isNull(xpEntries.reversedAt)
            )
          );
        keys.push(...related.map((row) => row.key));
      }
      for (const key of keys) {
        const existing = await entryState(tx, installationId, key);
        if (!existing) continue;
        delta += await applyPlan(
          tx,
          {
            installationId,
            memberId,
            key,
            source: "message",
            occurredAt: new Date(),
          },
          planReverse(existing)
        );
      }
    } else {
      const existing = await entryState(tx, installationId, decision.key);
      let plan: LedgerPlan;
      if (decision.kind === "set") {
        plan = planSet(existing, decision.amount);
      } else {
        const chat = CHAT_SOURCES.includes(decision.source);
        const amount =
          chat && !(existing && !existing.reversed)
            ? capChatXp(
                decision.amount,
                await chatXpOn(
                  tx,
                  installationId,
                  memberId,
                  decision.occurredAt
                ),
                settings.rules.chatDailyCap
              )
            : decision.amount;
        plan = planAward(existing, amount);
      }
      delta = await applyPlan(
        tx,
        {
          installationId,
          memberId,
          key: decision.key,
          source: decision.source,
          occurredAt: decision.occurredAt,
        },
        plan
      );
    }

    if (delta !== 0 || displayName) {
      await addToMember(tx, installationId, memberId, delta, displayName);
    }
    // Also when nothing changed: a retry may still owe badge work.
    await reconcileInTx(tx, installationId, memberId, settings, {
      notify: true,
    });
  });
}

/** Store a message's author, so reactions to it credit them. */
export async function recordMessage(
  installationId: string,
  message: {
    messageId: string;
    memberId: string;
    channelId: string;
    createdAt: Date;
  }
): Promise<void> {
  await getDb()
    .insert(messages)
    .values({ installationId, ...message })
    .onConflictDoNothing();
}

export async function forgetMessage(
  installationId: string,
  messageId: string
): Promise<void> {
  await getDb()
    .delete(messages)
    .where(
      and(
        eq(messages.installationId, installationId),
        eq(messages.messageId, messageId)
      )
    );
}

/**
 * Revoked or suspended members are hidden: badge revoked, off the
 * leaderboard. Granted, resumed or complimentary restores them silently.
 */
export async function setMemberHidden(
  installationId: string,
  memberId: string,
  hidden: boolean
): Promise<void> {
  await withMemberLock(installationId, memberId, async (tx) => {
    const settings = await getSettings(tx, installationId);
    if (hidden) {
      await tx
        .insert(members)
        .values({ installationId, memberId, hiddenAt: new Date() })
        .onConflictDoUpdate({
          target: [members.installationId, members.memberId],
          set: {
            hiddenAt: sql`coalesce(${members.hiddenAt}, now())`,
            updatedAt: new Date(),
          },
        });
    } else {
      await tx
        .update(members)
        .set({ hiddenAt: null, updatedAt: new Date() })
        .where(memberKey(installationId, memberId));
    }
    await reconcileInTx(tx, installationId, memberId, settings, {
      notify: false,
    });
  });
}

export class AdjustError extends Error {}

/** A staff adjustment (`manual:{uuid}`), positive or negative. */
export async function adjustXp(
  installationId: string,
  input: {
    memberId: string;
    amount: number;
    reason: string;
    actorName: string;
    displayName: string;
  }
): Promise<{ xp: number }> {
  return withMemberLock(installationId, input.memberId, async (tx) => {
    const settings = await getSettings(tx, installationId);
    const [row] = await tx
      .select({ xp: members.xp })
      .from(members)
      .where(memberKey(installationId, input.memberId))
      .limit(1);
    const current = row?.xp ?? 0;
    if (current + input.amount < 0) {
      throw new AdjustError(
        `That would take ${input.displayName} below 0 XP (they have ${current}).`
      );
    }
    await tx.insert(xpEntries).values({
      installationId,
      memberId: input.memberId,
      key: xpKeys.manual(crypto.randomUUID()),
      source: "manual",
      amount: input.amount,
      occurredAt: new Date(),
      reason: input.reason,
      actorName: input.actorName,
    });
    await addToMember(
      tx,
      installationId,
      input.memberId,
      input.amount,
      input.displayName
    );
    await reconcileInTx(tx, installationId, input.memberId, settings, {
      notify: true,
    });
    return { xp: current + input.amount };
  });
}

export async function pendingSyncCount(
  db: Executor,
  installationId: string,
  version: number
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(members)
    .where(
      and(
        eq(members.installationId, installationId),
        lt(members.syncedVersion, version)
      )
    );
  return row?.count ?? 0;
}

/**
 * One step of the post-edit re-sync, looped from the dashboard. First fixes
 * badge definitions (renames, removed levels), then re-checks up to
 * `SYNC_BATCH_SIZE` members, silently. Small batches keep each request
 * under the Workers subrequest limit.
 */
export async function syncStep(installationId: string): Promise<{
  phase: "badges" | "members";
  processed: number;
  remaining: number;
}> {
  const db = getDb();
  const settings = await getSettings(db, installationId);
  const stored = await badgeStore(db, installationId).list();

  if (badgeDefinitionsPending(settings.ladder, stored)) {
    const result = await syncBadgeDefinitions(
      levelContext(db, installationId, settings.ladder)
    );
    if (!result.blocked) {
      return {
        phase: "badges",
        processed: result.upserted + result.removed,
        remaining: await pendingSyncCount(db, installationId, settings.version),
      };
    }
  }

  const batch = await db
    .select({ memberId: members.memberId })
    .from(members)
    .where(
      and(
        eq(members.installationId, installationId),
        lt(members.syncedVersion, settings.version)
      )
    )
    .orderBy(asc(members.memberId))
    .limit(SYNC_BATCH_SIZE);

  for (const { memberId } of batch) {
    await withMemberLock(installationId, memberId, async (tx) => {
      // Re-read inside the lock: the ladder may have changed again.
      const current = await getSettings(tx, installationId);
      await reconcileInTx(tx, installationId, memberId, current, {
        notify: false,
      });
    });
  }

  return {
    phase: "members",
    processed: batch.length,
    remaining: await pendingSyncCount(db, installationId, settings.version),
  };
}
