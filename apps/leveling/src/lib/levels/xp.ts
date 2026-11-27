import { z } from "zod";

import type { AppWebhookEnvelope } from "@planeward/sdk/server";

/** Where an XP entry came from. `message` and `reaction` are chat XP. */
export const XP_SOURCES = [
  "message",
  "reaction",
  "module",
  "course",
  "event",
  "manual",
] as const;
export type XpSource = (typeof XP_SOURCES)[number];

export const CHAT_SOURCES: readonly XpSource[] = ["message", "reaction"];

const xpValue = z.number().int().min(0).max(10_000);

/** XP per activity. A daily chat cap of 0 means no cap. */
export const rulesSchema = z.object({
  message: xpValue,
  reaction: xpValue,
  module: xpValue,
  course: xpValue,
  eventAttended: xpValue,
  eventLeftEarly: xpValue,
  chatDailyCap: z.number().int().min(0).max(100_000),
});
export type XpRules = z.infer<typeof rulesSchema>;

export const DEFAULT_RULES: XpRules = {
  message: 1,
  reaction: 1,
  module: 5,
  course: 25,
  eventAttended: 10,
  eventLeftEarly: 5,
  chatDailyCap: 50,
};

/** Stored rules, or the defaults for anything missing or invalid. */
export function parseRules(value: unknown): XpRules {
  const parsed = rulesSchema.safeParse({
    ...DEFAULT_RULES,
    ...(value && typeof value === "object" ? value : {}),
  });
  return parsed.success ? parsed.data : DEFAULT_RULES;
}

/** Idempotency keys, unique per installation. */
export const xpKeys = {
  message: (messageId: string) => `message:${messageId}`,
  reaction: (messageId: string, reactorId: string, emoji: string) =>
    `reaction:${messageId}:${reactorId}:${emoji}`,
  /** Every reaction XP entry on one message. */
  reactionsOn: (messageId: string) => `reaction:${messageId}:`,
  module: (memberId: string, moduleId: string) =>
    `module:${memberId}:${moduleId}`,
  course: (memberId: string, courseId: string) =>
    `course:${memberId}:${courseId}`,
  event: (registrationId: string) => `event:${registrationId}`,
  manual: (id: string) => `manual:${id}`,
};

/**
 * What a webhook means for the ledger:
 * - `award`: add an entry once per key (chat awards count toward the cap).
 *   `memberId` is null for reactions: the reactor is not the one credited, so
 *   the author is looked up from the stored message.
 * - `set`: the entry for the key should be worth `amount` (0 removes it).
 * - `reverse`: undo the entry, and every entry whose key starts with
 *   `prefix` (reactions on a deleted message).
 */
export type XpDecision =
  | {
      kind: "award";
      memberId: string;
      key: string;
      source: XpSource;
      amount: number;
      occurredAt: Date;
    }
  | {
      kind: "award-author";
      messageId: string;
      reactorId: string;
      key: string;
      source: "reaction";
      amount: number;
      occurredAt: Date;
    }
  | {
      kind: "set";
      memberId: string;
      key: string;
      source: XpSource;
      amount: number;
      occurredAt: Date;
    }
  | {
      kind: "reverse";
      /** Known for messages and events; looked up from the entry otherwise. */
      memberId: string | null;
      key: string;
      prefix?: string;
    };

function date(iso: string, fallback: string): Date {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? new Date(fallback) : parsed;
}

/** The ledger decision for a webhook, or null when it earns nothing. */
export function xpDecision(
  envelope: AppWebhookEnvelope,
  rules: XpRules
): XpDecision | null {
  switch (envelope.event) {
    case "community.message.created": {
      const { data } = envelope;
      if (data.authorKind !== "member" || !data.memberId) return null;
      return {
        kind: "award",
        memberId: data.memberId,
        key: xpKeys.message(data.id),
        source: "message",
        amount: rules.message,
        occurredAt: date(data.createdAt, envelope.timestamp),
      };
    }
    case "community.message.deleted": {
      const { data } = envelope;
      if (!data.memberId) return null;
      return {
        kind: "reverse",
        memberId: data.memberId,
        key: xpKeys.message(data.id),
        prefix: xpKeys.reactionsOn(data.id),
      };
    }
    case "community.reaction.added": {
      const { data } = envelope;
      // Staff and app reactions carry no member id; only members' count.
      if (!data.memberId) return null;
      return {
        kind: "award-author",
        messageId: data.messageId,
        reactorId: data.memberId,
        key: xpKeys.reaction(data.messageId, data.memberId, data.emoji),
        source: "reaction",
        amount: rules.reaction,
        occurredAt: date(data.timestamp, envelope.timestamp),
      };
    }
    case "community.reaction.removed": {
      const { data } = envelope;
      if (!data.memberId) return null;
      return {
        kind: "reverse",
        memberId: null,
        key: xpKeys.reaction(data.messageId, data.memberId, data.emoji),
      };
    }
    case "community.module.completed": {
      const { data } = envelope;
      return {
        kind: "award",
        memberId: data.memberId,
        key: xpKeys.module(data.memberId, data.moduleId),
        source: "module",
        amount: rules.module,
        occurredAt: date(data.completedAt, envelope.timestamp),
      };
    }
    case "community.course.completed": {
      const { data } = envelope;
      return {
        kind: "award",
        memberId: data.memberId,
        key: xpKeys.course(data.memberId, data.courseId),
        source: "course",
        amount: rules.course,
        occurredAt: date(data.completedAt, envelope.timestamp),
      };
    }
    case "event.attendance_classified": {
      const { data } = envelope;
      if (!data.memberId) return null;
      const amount =
        data.attendance === "ATTENDED"
          ? rules.eventAttended
          : data.attendance === "LEFT_EARLY"
            ? rules.eventLeftEarly
            : 0;
      return {
        kind: "set",
        memberId: data.memberId,
        key: xpKeys.event(data.id),
        source: "event",
        amount,
        occurredAt: new Date(envelope.timestamp),
      };
    }
    case "event.registration_cancelled": {
      const { data } = envelope;
      if (!data.memberId) return null;
      return {
        kind: "reverse",
        memberId: data.memberId,
        key: xpKeys.event(data.id),
      };
    }
    default:
      return null;
  }
}

/** Start (inclusive) and end (exclusive) of the UTC day holding `at`. */
export function utcDay(at: Date): { start: Date; end: Date } {
  const start = new Date(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate())
  );
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

/** Chat XP still allowed today: the whole amount, part of it, or 0. */
export function capChatXp(
  amount: number,
  usedToday: number,
  dailyCap: number
): number {
  if (amount <= 0) return 0;
  if (dailyCap <= 0) return amount;
  return Math.max(0, Math.min(amount, dailyCap - usedToday));
}

export type LedgerEntryState = { amount: number; reversed: boolean } | null;

/**
 * How to change one ledger entry. `delta` is what the member's total moves by.
 * - `insert`: a new entry worth `amount`
 * - `restore`: un-reverse it, now worth `amount`
 * - `update`: still active, now worth `amount`
 * - `reverse`: mark it reversed
 */
export type LedgerPlan =
  | { action: "none"; delta: 0 }
  | { action: "insert" | "restore" | "update"; amount: number; delta: number }
  | { action: "reverse"; delta: number };

const NONE: LedgerPlan = { action: "none", delta: 0 };

/** `award` (amount already capped): once per key; a reversed key comes back. */
export function planAward(
  existing: LedgerEntryState,
  amount: number
): LedgerPlan {
  if (existing && !existing.reversed) return NONE;
  if (amount <= 0) return NONE;
  return existing
    ? { action: "restore", amount, delta: amount }
    : { action: "insert", amount, delta: amount };
}

/** `set`: the entry ends up worth `amount`, or reversed at 0. */
export function planSet(
  existing: LedgerEntryState,
  amount: number
): LedgerPlan {
  if (amount <= 0) return planReverse(existing);
  if (!existing) return { action: "insert", amount, delta: amount };
  if (existing.reversed) return { action: "restore", amount, delta: amount };
  if (existing.amount === amount) return NONE;
  return { action: "update", amount, delta: amount - existing.amount };
}

export function planReverse(existing: LedgerEntryState): LedgerPlan {
  if (!existing || existing.reversed) return NONE;
  return { action: "reverse", delta: -existing.amount };
}
