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
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { CodeStatus, HolderKind, MembershipStatus } from "@/lib/codes";
import type { FramabilityResult } from "@/lib/framability";

export type { CodeStatus, HolderKind, MembershipStatus };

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

export type ChannelSource = "webhook" | "viewer";

/**
 * The app's channels per installation. Signed `app.channel_added` webhooks
 * upsert them; a verified experience token inserts a row it hasn't seen yet.
 * Dashboard routes only target a channel listed here.
 */
export const appChannels = pgTable(
  "app_channels",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    name: text("name"),
    categoryId: text("category_id"),
    source: text("source").$type<ChannelSource>().notNull(),
    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.installationId, table.channelId] }),
    check("app_channels_source_check", sql`source in ('webhook', 'viewer')`),
  ]
);

export type EmbedMode = "embed" | "launch";

/** The site a channel shows, set by staff. One per channel. */
export const embedConfigs = pgTable(
  "embed_configs",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    url: text("url").notNull(),
    mode: text("mode").$type<EmbedMode>().notNull(),
    codesEnabled: boolean("codes_enabled").notNull().default(false),
    lowPoolThreshold: integer("low_pool_threshold").notNull().default(10),
    /** The last server-side check of `url`, or null if it never ran. */
    framability: jsonb("framability").$type<FramabilityResult>(),
    updatedBy: text("updated_by").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.installationId, table.channelId] }),
    check("embed_configs_mode_check", sql`mode in ('embed', 'launch')`),
    check("embed_configs_title_check", sql`char_length(title) <= 80`),
    check(
      "embed_configs_description_check",
      sql`char_length(description) <= 240`
    ),
  ]
);

/**
 * A channel's pool of access codes. A claimed code is bound to one holder
 * (`member_id` is the viewer's `sub`); the partial unique index keeps it to
 * one claimed code per holder per channel. A revoked code keeps its holder,
 * so the holder sees "turned off" rather than claiming another.
 */
export const accessCodes = pgTable(
  "access_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    code: text("code").notNull(),
    status: text("status").$type<CodeStatus>().notNull().default("available"),
    memberId: text("member_id"),
    memberName: text("member_name"),
    holderKind: text("holder_kind").$type<HolderKind>(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
    assignedBy: text("assigned_by"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: text("revoked_by"),
    revokedReason: text("revoked_reason"),
    importedBy: text("imported_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("access_codes_channel_code_key").on(
      table.installationId,
      table.channelId,
      table.code
    ),
    uniqueIndex("access_codes_one_claimed_per_member_key")
      .on(table.installationId, table.channelId, table.memberId)
      .where(sql`status = 'claimed'`),
    index("access_codes_channel_status_created_idx").on(
      table.installationId,
      table.channelId,
      table.status,
      table.createdAt
    ),
    check(
      "access_codes_status_check",
      sql`status in ('available', 'claimed', 'revoked')`
    ),
    check(
      "access_codes_holder_kind_check",
      sql`holder_kind is null or holder_kind in ('member', 'staff')`
    ),
    check(
      "access_codes_claimed_has_holder_check",
      sql`status <> 'claimed' or member_id is not null`
    ),
  ]
);

/**
 * Latest membership status per member, from signed `community.membership.*`
 * webhooks. `event_at` is the envelope timestamp, so an older delivery that
 * arrives late never overwrites a newer one. No row means active.
 */
export const memberStatus = pgTable(
  "member_status",
  {
    installationId: text("installation_id").notNull(),
    memberId: text("member_id").notNull(),
    status: text("status").$type<MembershipStatus>().notNull(),
    eventAt: timestamp("event_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.installationId, table.memberId] }),
    check(
      "member_status_status_check",
      sql`status in ('ACTIVE', 'SUSPENDED', 'REVOKED')`
    ),
  ]
);

export type Installation = typeof installations.$inferSelect;
export type NewInstallation = typeof installations.$inferInsert;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type AppChannel = typeof appChannels.$inferSelect;
export type EmbedConfig = typeof embedConfigs.$inferSelect;
export type AccessCode = typeof accessCodes.$inferSelect;
export type MemberStatus = typeof memberStatus.$inferSelect;
