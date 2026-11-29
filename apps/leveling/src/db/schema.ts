import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import {
  DEFAULT_ANNOUNCE_MIN_LEVEL,
  DEFAULT_ANNOUNCE_TEMPLATE,
  type AnnounceErrorCode,
} from "../lib/levels/announce";
import type { Ladder } from "../lib/levels/ladder";
import type { XpRules } from "../lib/levels/xp";

/** One row per Planeward installation, keyed by installationId. */
export const installations = pgTable("installations", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  workspaceName: text("workspace_name").notNull(),
  grantedPermissions: text("granted_permissions").array().notNull().default([]),
  installedAt: timestamp("installed_at", { withTimezone: true }).notNull(),
  uninstalledAt: timestamp("uninstalled_at", { withTimezone: true }),
});

/** Webhook delivery log; the primary key dedupes `x-planeward-delivery`. */
export const webhookDeliveries = pgTable("webhook_deliveries", {
  deliveryId: text("delivery_id").primaryKey(),
  event: text("event").notNull(),
  installationId: text("installation_id").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * The ladder and XP rules per installation (levels are community-wide). No
 * row means the defaults. `ladderVersion` goes up on every ladder edit that
 * changes a badge (a name or an XP threshold); members whose `syncedVersion`
 * is behind still need their badge re-checked. `announce*` configure
 * level-up messages in a chat channel; per-level overrides are the ladder
 * levels' `announceMessage`.
 */
export const levelSettings = pgTable("level_settings", {
  installationId: text("installation_id").primaryKey(),
  ladder: jsonb("ladder").$type<Ladder>().notNull(),
  rules: jsonb("rules").$type<XpRules>().notNull(),
  ladderVersion: integer("ladder_version").notNull().default(0),
  announceEnabled: boolean("announce_enabled").notNull().default(false),
  announceChannelId: text("announce_channel_id"),
  announceTemplate: text("announce_template")
    .notNull()
    .default(DEFAULT_ANNOUNCE_TEMPLATE),
  /** `{member}` is an `@[id]` mention; otherwise the member's escaped name. */
  announceMention: boolean("announce_mention").notNull().default(true),
  /** No message for levels below this one. */
  announceMinLevel: integer("announce_min_level")
    .notNull()
    .default(DEFAULT_ANNOUNCE_MIN_LEVEL),
  /** Why the last level-up message couldn't be posted, until one is. */
  announceLastError: text("announce_last_error").$type<AnnounceErrorCode>(),
  announceLastErrorAt: timestamp("announce_last_error_at", {
    withTimezone: true,
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * One row per member with XP (or a membership change). `xp` is the sum of
 * their active ledger entries, kept in step in the same transaction.
 * `badgeLevel` is the level badge they hold; `notifiedLevel` the highest
 * level announced (or reached silently), so each level is announced once.
 * `announcedLevel` is the highest level claimed for a chat message, so a
 * redelivered webhook never posts the same level-up twice.
 */
export const members = pgTable(
  "members",
  {
    installationId: text("installation_id").notNull(),
    memberId: text("member_id").notNull(),
    displayName: text("display_name"),
    xp: integer("xp").notNull().default(0),
    badgeLevel: integer("badge_level"),
    notifiedLevel: integer("notified_level").notNull().default(1),
    announcedLevel: integer("announced_level").notNull().default(0),
    /** Revoked or suspended: no badge, off the leaderboard. */
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    syncedVersion: integer("synced_version").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.installationId, table.memberId] }),
    index("members_installation_xp_idx").on(table.installationId, table.xp),
  ]
);

/**
 * The XP ledger. `key` makes every award idempotent per installation
 * (`message:{id}`, `reaction:{msg}:{reactor}:{emoji}`, `module:…`,
 * `course:…`, `event:{registrationId}`, `manual:{uuid}`). Deletes and
 * un-reactions set `reversedAt` instead of deleting, and `amount` is kept as
 * awarded, so a reversal takes back exactly what was given.
 */
export const xpEntries = pgTable(
  "xp_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    memberId: text("member_id").notNull(),
    key: text("key").notNull(),
    source: text("source", {
      enum: ["message", "reaction", "module", "course", "event", "manual"],
    }).notNull(),
    amount: integer("amount").notNull(),
    /** When the activity happened (for the daily chat cap and 30 days). */
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    reversedAt: timestamp("reversed_at", { withTimezone: true }),
    /** Manual adjustments: why, and the staff member who made it. */
    reason: text("reason"),
    actorName: text("actor_name"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("xp_entries_installation_key_unique").on(
      table.installationId,
      table.key
    ),
    index("xp_entries_member_occurred_idx").on(
      table.installationId,
      table.memberId,
      table.occurredAt
    ),
    index("xp_entries_installation_occurred_idx").on(
      table.installationId,
      table.occurredAt
    ),
    check(
      "xp_entries_source_check",
      sql`${table.source} in ('message', 'reaction', 'module', 'course', 'event', 'manual')`
    ),
  ]
);

/**
 * Message authors from `community.message.created`. Reaction webhooks name
 * only the reactor, so reaction XP is credited to the author found here.
 */
export const messages = pgTable(
  "messages",
  {
    installationId: text("installation_id").notNull(),
    messageId: text("message_id").notNull(),
    memberId: text("member_id").notNull(),
    channelId: text("channel_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.messageId] })]
);

/** The Planeward badge id per level, and what it was last upserted as. */
export const levelBadges = pgTable(
  "level_badges",
  {
    installationId: text("installation_id").notNull(),
    level: integer("level").notNull(),
    badgeId: text("badge_id").notNull(),
    fingerprint: text("fingerprint").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.level] })]
);

export type Installation = typeof installations.$inferSelect;
export type NewInstallation = typeof installations.$inferInsert;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type LevelSettings = typeof levelSettings.$inferSelect;
export type Member = typeof members.$inferSelect;
export type XpEntry = typeof xpEntries.$inferSelect;
