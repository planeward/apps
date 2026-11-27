import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";

import {
  accessCodes,
  getDb,
  memberStatus,
  type AccessCode,
  type HolderKind,
  type MembershipStatus,
} from "@/db";

import {
  isLapsed,
  maskCode,
  transitionCode,
  type CodeAction,
  type CodeFilter,
  type PoolCounts,
} from "./codes";
import type { AccessCodeRowJson } from "./types";

type Scope = { installationId: string; channelId: string };

function inChannel({ installationId, channelId }: Scope) {
  return and(
    eq(accessCodes.installationId, installationId),
    eq(accessCodes.channelId, channelId)
  );
}

/** Postgres unique violation, through drizzle's error wrapper. */
export function isUniqueViolation(error: unknown): boolean {
  for (let cause = error; cause; cause = (cause as { cause?: unknown }).cause) {
    if ((cause as { code?: unknown }).code === "23505") return true;
    if (typeof cause !== "object") break;
  }
  return false;
}

/** The holder's claimed code, else their latest revoked one, else null. */
export async function heldCode(
  scope: Scope,
  memberId: string
): Promise<AccessCode | null> {
  const [row] = await getDb()
    .select()
    .from(accessCodes)
    .where(
      and(
        inChannel(scope),
        eq(accessCodes.memberId, memberId),
        inArray(accessCodes.status, ["claimed", "revoked"])
      )
    )
    .orderBy(
      sql`${accessCodes.status} = 'claimed' desc`,
      desc(accessCodes.revokedAt)
    )
    .limit(1);
  return row ?? null;
}

export async function poolCounts(scope: Scope): Promise<PoolCounts> {
  const rows = await getDb()
    .select({ status: accessCodes.status, count: sql<number>`count(*)::int` })
    .from(accessCodes)
    .where(inChannel(scope))
    .groupBy(accessCodes.status);
  const counts: PoolCounts = { available: 0, claimed: 0, revoked: 0 };
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

export async function membershipOf(
  installationId: string,
  memberId: string
): Promise<{ status: MembershipStatus; eventAt: Date } | null> {
  const [row] = await getDb()
    .select({ status: memberStatus.status, eventAt: memberStatus.eventAt })
    .from(memberStatus)
    .where(
      and(
        eq(memberStatus.installationId, installationId),
        eq(memberStatus.memberId, memberId)
      )
    )
    .limit(1);
  return row ?? null;
}

/**
 * Store a membership status unless a newer event is already stored. The
 * `where` repeats `shouldApplyMembership` in SQL, so two concurrent
 * deliveries can't overwrite a newer one.
 */
export async function setMembership(entry: {
  installationId: string;
  memberId: string;
  status: MembershipStatus;
  eventAt: Date;
}): Promise<void> {
  const now = new Date();
  await getDb()
    .insert(memberStatus)
    .values({ ...entry, updatedAt: now })
    .onConflictDoUpdate({
      target: [memberStatus.installationId, memberStatus.memberId],
      set: { status: entry.status, eventAt: entry.eventAt, updatedAt: now },
      setWhere: sql`${memberStatus.eventAt} <= excluded.event_at`,
    });
}

export type ClaimResult =
  | { status: "claimed"; code: string }
  | { status: "revoked" }
  | { status: "empty" };

/**
 * Claim one code for a holder, idempotently. In one transaction:
 * 1. an advisory lock per (installation, channel, holder) serializes the
 *    holder's own requests;
 * 2. an existing claimed code is returned (or `revoked` if theirs is off);
 * 3. the oldest available code is picked `FOR UPDATE SKIP LOCKED`, so
 *    members claiming at once take different codes, and updated only if it
 *    is still available.
 * A unique violation (staff assigned this holder a code meanwhile) re-reads.
 */
export async function claimCode(
  scope: Scope & {
    memberId: string;
    memberName: string;
    holderKind: HolderKind;
  }
): Promise<ClaimResult> {
  const lockKey = `${scope.installationId}:${scope.channelId}:${scope.memberId}`;
  try {
    return await getDb().transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}::text, 0))`
      );

      const [held] = await tx
        .select({ status: accessCodes.status, code: accessCodes.code })
        .from(accessCodes)
        .where(
          and(
            inChannel(scope),
            eq(accessCodes.memberId, scope.memberId),
            inArray(accessCodes.status, ["claimed", "revoked"])
          )
        )
        .orderBy(sql`${accessCodes.status} = 'claimed' desc`)
        .limit(1);
      if (held?.status === "claimed") {
        return { status: "claimed", code: held.code } as const;
      }
      if (held?.status === "revoked") return { status: "revoked" } as const;

      // A few tries: a code picked here can be taken by staff in between.
      for (let attempt = 0; attempt < 3; attempt++) {
        const [next] = await tx
          .select({ id: accessCodes.id })
          .from(accessCodes)
          .where(and(inChannel(scope), eq(accessCodes.status, "available")))
          .orderBy(asc(accessCodes.createdAt), asc(accessCodes.id))
          .limit(1)
          .for("update", { skipLocked: true });
        if (!next) return { status: "empty" } as const;

        const [claimed] = await tx
          .update(accessCodes)
          .set({
            status: "claimed",
            memberId: scope.memberId,
            memberName: scope.memberName,
            holderKind: scope.holderKind,
            claimedAt: new Date(),
            assignedBy: null,
          })
          .where(
            and(
              eq(accessCodes.id, next.id),
              eq(accessCodes.status, "available")
            )
          )
          .returning({ code: accessCodes.code });
        if (claimed) return { status: "claimed", code: claimed.code } as const;
      }
      return { status: "empty" } as const;
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const held = await heldCode(scope, scope.memberId);
    if (held?.status === "claimed")
      return { status: "claimed", code: held.code };
    if (held?.status === "revoked") return { status: "revoked" };
    throw error;
  }
}

/** Insert new codes; codes already in the channel's pool are skipped. */
export async function importCodes(
  scope: Scope,
  codes: readonly string[],
  importedBy: string
): Promise<{ added: number }> {
  let added = 0;
  const db = getDb();
  for (let i = 0; i < codes.length; i += 1000) {
    const rows = codes.slice(i, i + 1000).map((code) => ({
      ...scope,
      code,
      importedBy,
    }));
    const inserted = await db
      .insert(accessCodes)
      .values(rows)
      .onConflictDoNothing({
        target: [
          accessCodes.installationId,
          accessCodes.channelId,
          accessCodes.code,
        ],
      })
      .returning({ id: accessCodes.id });
    added += inserted.length;
  }
  return { added };
}

export const CODE_PAGE_SIZE = 50;

/** One page of a channel's codes for staff, codes masked. */
export async function listCodes(
  scope: Scope,
  options: { filter: CodeFilter; search: string; offset: number }
): Promise<{ data: AccessCodeRowJson[]; nextOffset: number | null }> {
  const lapsed = sql`${memberStatus.status} in ('SUSPENDED', 'REVOKED')`;
  const filter =
    options.filter === "all"
      ? undefined
      : options.filter === "lapsed"
        ? and(eq(accessCodes.status, "claimed"), lapsed)
        : options.filter === "claimed"
          ? and(
              eq(accessCodes.status, "claimed"),
              sql`(${memberStatus.status} is null or ${memberStatus.status} = 'ACTIVE')`
            )
          : eq(accessCodes.status, options.filter);
  const term = options.search.replace(/[\\%_]/g, (char) => `\\${char}`);
  const search = term
    ? or(
        ilike(accessCodes.code, `%${term}%`),
        ilike(accessCodes.memberName, `%${term}%`)
      )
    : undefined;

  const rows = await getDb()
    .select({ code: accessCodes, membership: memberStatus.status })
    .from(accessCodes)
    .leftJoin(
      memberStatus,
      and(
        eq(memberStatus.installationId, accessCodes.installationId),
        eq(memberStatus.memberId, accessCodes.memberId)
      )
    )
    .where(and(inChannel(scope), filter, search))
    .orderBy(
      desc(accessCodes.claimedAt),
      desc(accessCodes.createdAt),
      asc(accessCodes.id)
    )
    .limit(CODE_PAGE_SIZE + 1)
    .offset(options.offset);

  const data = rows.slice(0, CODE_PAGE_SIZE).map(({ code, membership }) => ({
    id: code.id,
    codeMasked: maskCode(code.code),
    status: code.status,
    lapsed: code.status === "claimed" && isLapsed(membership),
    memberId: code.memberId,
    memberName: code.memberName,
    holderKind: code.holderKind,
    claimedAt: code.claimedAt?.toISOString() ?? null,
    assignedBy: code.assignedBy,
    revokedAt: code.revokedAt?.toISOString() ?? null,
    revokedReason: code.revokedReason,
    createdAt: code.createdAt.toISOString(),
  }));
  return {
    data,
    nextOffset:
      rows.length > CODE_PAGE_SIZE ? options.offset + CODE_PAGE_SIZE : null,
  };
}

export type CodeActionResult =
  { ok: true; deleted: boolean } | { ok: false; status: number; error: string };

/**
 * Apply a staff action to one code of the installation. The row is locked
 * while the transition is decided, so two staff can't race on it.
 */
export async function applyCodeAction(
  installationId: string,
  codeId: string,
  action: CodeAction,
  actorId: string
): Promise<CodeActionResult> {
  try {
    return await getDb().transaction(async (tx) => {
      const [code] = await tx
        .select()
        .from(accessCodes)
        .where(
          and(
            eq(accessCodes.id, codeId),
            eq(accessCodes.installationId, installationId)
          )
        )
        .limit(1)
        .for("update");
      if (!code) {
        return { ok: false, status: 404, error: "Code not found." } as const;
      }
      const result = transitionCode(code, action, {
        id: actorId,
        now: new Date(),
      });
      if (!result.ok) {
        return { ok: false, status: 409, error: result.error } as const;
      }
      if (result.delete) {
        await tx.delete(accessCodes).where(eq(accessCodes.id, code.id));
        return { ok: true, deleted: true } as const;
      }
      await tx
        .update(accessCodes)
        .set(result.next)
        .where(eq(accessCodes.id, code.id));
      return { ok: true, deleted: false } as const;
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return {
      ok: false,
      status: 409,
      error: "That member already holds a code in this channel.",
    };
  }
}

/** Codes per channel and status for the installation, lapsed separately. */
export async function countsByChannel(
  installationId: string
): Promise<Map<string, PoolCounts & { lapsed: number }>> {
  const rows = await getDb()
    .select({
      channelId: accessCodes.channelId,
      available: sql<number>`(count(*) filter (where ${accessCodes.status} = 'available'))::int`,
      claimed: sql<number>`(count(*) filter (where ${accessCodes.status} = 'claimed'))::int`,
      revoked: sql<number>`(count(*) filter (where ${accessCodes.status} = 'revoked'))::int`,
      lapsed: sql<number>`(count(*) filter (where ${accessCodes.status} = 'claimed' and ${memberStatus.status} in ('SUSPENDED', 'REVOKED')))::int`,
    })
    .from(accessCodes)
    .leftJoin(
      memberStatus,
      and(
        eq(memberStatus.installationId, accessCodes.installationId),
        eq(memberStatus.memberId, accessCodes.memberId)
      )
    )
    .where(eq(accessCodes.installationId, installationId))
    .groupBy(accessCodes.channelId);
  return new Map(rows.map(({ channelId, ...counts }) => [channelId, counts]));
}
