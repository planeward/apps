/**
 * Access-code rules, kept pure so the routes and tests share them. This app
 * only hands codes out; the tool that accepts them validates them.
 */

export type CodeStatus = "available" | "claimed" | "revoked";
export type MembershipStatus = "ACTIVE" | "SUSPENDED" | "REVOKED";
export type HolderKind = "member" | "staff";

/** What the viewer's access-code panel shows. */
export type CodeViewState =
  /** Codes are off in this channel. */
  | "disabled"
  /** The viewer holds a code: show it. */
  | "show"
  /** The viewer's membership lapsed: hide the code (staff see Lapsed). */
  | "hidden_lapsed"
  /** Staff turned the viewer's code off. */
  | "revoked"
  | "can_claim"
  | "pool_empty"
  /** The viewer's plan doesn't include `codes.claim`. */
  | "not_allowed";

export type CodeViewInput = {
  codesEnabled: boolean;
  /** The viewer's claimed code, else their revoked one, else null. */
  held: { status: "claimed" | "revoked" } | null;
  /** From `member_status`; null (no row) means active. */
  membership: MembershipStatus | null;
  canClaim: boolean;
  available: number;
};

export function isLapsed(membership: MembershipStatus | null): boolean {
  return membership === "SUSPENDED" || membership === "REVOKED";
}

export function codeViewState(input: CodeViewInput): CodeViewState {
  if (!input.codesEnabled) return "disabled";
  if (isLapsed(input.membership)) return "hidden_lapsed";
  // A bound code shows even without `codes.claim`: it was granted earlier.
  if (input.held?.status === "claimed") return "show";
  if (input.held?.status === "revoked") return "revoked";
  if (!input.canClaim) return "not_allowed";
  if (input.available <= 0) return "pool_empty";
  return "can_claim";
}

/** The fields of a code that a transition reads and writes. */
export type CodeRecord = {
  status: CodeStatus;
  memberId: string | null;
  memberName: string | null;
  holderKind: HolderKind | null;
  claimedAt: Date | null;
  assignedBy: string | null;
  revokedAt: Date | null;
  revokedBy: string | null;
  revokedReason: string | null;
};

export type CodeAction =
  | { type: "revoke"; reason?: string }
  | { type: "restore" }
  | { type: "release" }
  | { type: "assign"; memberId: string; memberName: string }
  | { type: "delete" };

export type TransitionResult =
  | { ok: true; delete: true }
  | { ok: true; delete: false; next: Partial<CodeRecord> }
  | { ok: false; error: string };

const CLEARED_HOLDER = {
  memberId: null,
  memberName: null,
  holderKind: null,
  claimedAt: null,
  assignedBy: null,
} as const;

const CLEARED_REVOKE = {
  revokedAt: null,
  revokedBy: null,
  revokedReason: null,
} as const;

/**
 * Staff actions on one code:
 * - revoke: available or claimed → revoked; the holder keeps it, turned off.
 * - restore: revoked → claimed for its holder, or available if it had none.
 * - release: claimed → available, so another member can claim it.
 * - assign: available → claimed by the given member.
 * - delete: only an available code (a handed-out one is revoked instead).
 */
export function transitionCode(
  code: CodeRecord,
  action: CodeAction,
  actor: { id: string; now: Date }
): TransitionResult {
  switch (action.type) {
    case "revoke": {
      if (code.status === "revoked") {
        return { ok: false, error: "This code is already turned off." };
      }
      return {
        ok: true,
        delete: false,
        next: {
          status: "revoked",
          revokedAt: actor.now,
          revokedBy: actor.id,
          revokedReason: action.reason?.trim() || null,
        },
      };
    }
    case "restore": {
      if (code.status !== "revoked") {
        return { ok: false, error: "Only a turned-off code can be restored." };
      }
      return {
        ok: true,
        delete: false,
        next: {
          status: code.memberId ? "claimed" : "available",
          ...CLEARED_REVOKE,
        },
      };
    }
    case "release": {
      if (code.status !== "claimed") {
        return { ok: false, error: "Only a claimed code can be released." };
      }
      return {
        ok: true,
        delete: false,
        next: { status: "available", ...CLEARED_HOLDER },
      };
    }
    case "assign": {
      if (code.status !== "available") {
        return { ok: false, error: "Only an available code can be assigned." };
      }
      return {
        ok: true,
        delete: false,
        next: {
          status: "claimed",
          memberId: action.memberId,
          memberName: action.memberName,
          holderKind: "member",
          claimedAt: actor.now,
          assignedBy: actor.id,
        },
      };
    }
    case "delete": {
      if (code.status !== "available") {
        return {
          ok: false,
          error: "Only an available code can be deleted. Turn it off instead.",
        };
      }
      return { ok: true, delete: true };
    }
  }
}

/** How staff filter a channel's codes. Lapsed: claimed by a lapsed member. */
export type CodeFilter = "all" | "available" | "claimed" | "lapsed" | "revoked";

export type PoolCounts = {
  available: number;
  claimed: number;
  revoked: number;
};

export type PoolHealth = PoolCounts & {
  level: "ok" | "low" | "empty";
  threshold: number;
};

/** `empty` with no available codes, `low` at or under the threshold. */
export function poolHealth(counts: PoolCounts, threshold: number): PoolHealth {
  const level =
    counts.available <= 0
      ? "empty"
      : counts.available <= threshold
        ? "low"
        : "ok";
  return { ...counts, level, threshold };
}

/**
 * Out-of-order guard for `community.membership.*`: apply an event only if
 * it is at least as new as the one already stored.
 */
export function shouldApplyMembership(
  stored: { eventAt: Date } | null,
  eventAt: Date
): boolean {
  if (Number.isNaN(eventAt.getTime())) return false;
  return !stored || eventAt.getTime() >= stored.eventAt.getTime();
}

/** Show only the end of a code, so a table on screen doesn't leak the pool. */
export function maskCode(code: string): string {
  const visible = Math.min(4, Math.floor(code.length / 2));
  const hidden = Math.min(8, code.length - visible);
  return "•".repeat(hidden) + code.slice(code.length - visible);
}
