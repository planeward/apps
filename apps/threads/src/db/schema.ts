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

/** A member mentioned in a post, with the name Planeward reported at write time. */
export type StoredMention = { id: string; name: string };

/**
 * A forum thread in one channel. Always scope queries by installationId +
 * channelId from verified claims.
 */
export const threads = pgTable(
  "threads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    authorId: text("author_id").notNull(),
    authorName: text("author_name").notNull(),
    title: text("title").notNull(),
    /** Plate value, validated by `parseRichContent`. */
    content: jsonb("content").$type<RichContent>().notNull(),
    /** Plain-text extract of `content`, for previews. */
    contentText: text("content_text").notNull(),
    mentions: jsonb("mentions").$type<StoredMention[]>().notNull().default([]),
    pinnedAt: timestamp("pinned_at", { withTimezone: true }),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    /** Creation or latest comment; the "Latest activity" sort. */
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    commentCount: integer("comment_count").notNull().default(0),
  },
  (table) => [
    index("threads_installation_channel_activity_idx").on(
      table.installationId,
      table.channelId,
      table.lastActivityAt
    ),
  ]
);

/** A flat, markdown comment on a thread. Deleting the thread deletes its comments. */
export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    authorId: text("author_id").notNull(),
    authorName: text("author_name").notNull(),
    /** Markdown with `@[memberId]` mention tokens. */
    body: text("body").notNull(),
    mentions: jsonb("mentions").$type<StoredMention[]>().notNull().default([]),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("comments_thread_created_idx").on(table.threadId, table.createdAt),
  ]
);

/**
 * One member's emoji on a thread (`commentId` null) or on one of its
 * comments. Unique per target, member and emoji, so a toggle is idempotent.
 */
export const reactions = pgTable(
  "reactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => threads.id, { onDelete: "cascade" }),
    commentId: uuid("comment_id").references(() => comments.id, {
      onDelete: "cascade",
    }),
    memberId: text("member_id").notNull(),
    emoji: text("emoji").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("reactions_target_member_emoji_key")
      .on(table.threadId, table.commentId, table.memberId, table.emoji)
      .nullsNotDistinct(),
  ]
);

/**
 * An uploaded image in S3-compatible storage. Unattached until a thread or
 * comment that uses it is saved; deleting the thread or comment deletes the
 * object first, then these rows cascade.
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
    threadId: uuid("thread_id").references(() => threads.id, {
      onDelete: "cascade",
    }),
    commentId: uuid("comment_id").references(() => comments.id, {
      onDelete: "cascade",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("uploads_thread_idx").on(table.threadId),
    index("uploads_comment_idx").on(table.commentId),
  ]
);

/** A channel's forum heading, set by its moderators. One row per channel. */
export const channelSettings = pgTable(
  "channel_settings",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    updatedBy: text("updated_by").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.channelId] })]
);

/**
 * Staff authors' avatars. A staff viewer's token `sub` is their workspace
 * membership, which the community members API doesn't know, so their avatar
 * comes from their own token and is kept here. It's their profile image, not
 * a signed link; member avatars are signed and are never stored.
 */
export const staffAvatars = pgTable(
  "staff_avatars",
  {
    installationId: text("installation_id").notNull(),
    staffId: text("staff_id").notNull(),
    avatarUrl: text("avatar_url"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.staffId] })]
);

export type Installation = typeof installations.$inferSelect;
export type NewInstallation = typeof installations.$inferInsert;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type Thread = typeof threads.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Reaction = typeof reactions.$inferSelect;
export type Upload = typeof uploads.$inferSelect;
export type ChannelSettings = typeof channelSettings.$inferSelect;
