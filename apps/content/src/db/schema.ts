import {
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

import type { RichContent } from "@repo/rich-text/content";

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
 * The app's channels in an installation. Filled from signed
 * `app.channel_added` webhooks, and lazily by `GET /api/page` (a verified
 * experience token), so a dashboard route only targets a known channel.
 */
export const channels = pgTable(
  "channels",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    /** From `app.channel_added`; null for a channel first seen in a token. */
    name: text("name"),
    categoryId: text("category_id"),
    addedAt: timestamp("added_at", { withTimezone: true }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.channelId] })]
);

/**
 * One published revision of a channel's page. Numbered per page from 1; the
 * newest 50 are kept.
 */
export const revisions = pgTable(
  "revisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    /** Plate value, validated by `parsePageContent`. */
    content: jsonb("content").$type<RichContent>().notNull(),
    /** Plain-text extract of `content`. */
    contentText: text("content_text").notNull(),
    imageIds: uuid("image_ids").array().notNull().default([]),
    publishedAt: timestamp("published_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    publishedBy: text("published_by").notNull(),
    publishedByName: text("published_by_name").notNull(),
    /** The revision this one was restored from, if any. */
    restoredFromNumber: integer("restored_from_number"),
  },
  (table) => [
    unique("revisions_page_number_key").on(
      table.installationId,
      table.channelId,
      table.number
    ),
  ]
);

/**
 * A channel's page: the editors' draft, and a pointer to the published
 * revision. `draftVersion` goes up on every draft write, so a save based on
 * an older version is rejected (optimistic concurrency).
 */
export const pages = pgTable(
  "pages",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    draftTitle: text("draft_title").notNull().default(""),
    /** Null until the first save, and after discarding a never-published draft. */
    draftContent: jsonb("draft_content").$type<RichContent>(),
    draftImageIds: uuid("draft_image_ids").array().notNull().default([]),
    draftVersion: integer("draft_version").notNull().default(0),
    draftUpdatedAt: timestamp("draft_updated_at", { withTimezone: true }),
    draftUpdatedBy: text("draft_updated_by"),
    draftUpdatedByName: text("draft_updated_by_name"),
    /** Revision number last restored into the draft. */
    draftRestoredFrom: integer("draft_restored_from"),
    publishedRevisionId: uuid("published_revision_id").references(
      () => revisions.id,
      { onDelete: "set null" }
    ),
    /** The `draftVersion` that was published; equal means no unpublished changes. */
    publishedVersion: integer("published_version"),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.channelId] })]
);

/**
 * An image in S3-compatible storage. It belongs to the channel's page:
 * `attachedAt` is set once a draft uses it, and publishing collects the ones
 * no draft or kept revision uses.
 */
export const uploads = pgTable(
  "uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    uploaderId: text("uploader_id").notNull(),
    objectKey: text("object_key").notNull().unique(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    attachedAt: timestamp("attached_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("uploads_installation_channel_idx").on(
      table.installationId,
      table.channelId
    ),
  ]
);

export type Installation = typeof installations.$inferSelect;
export type NewInstallation = typeof installations.$inferInsert;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type Channel = typeof channels.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type Revision = typeof revisions.$inferSelect;
export type Upload = typeof uploads.$inferSelect;
