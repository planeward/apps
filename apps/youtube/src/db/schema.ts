import {
  boolean,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

/** One row per Planeward installation, keyed by installationId. */
export const installations = pgTable("installations", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull(),
  workspaceName: text("workspace_name").notNull(),
  grantedPermissions: text("granted_permissions").array().notNull().default([]),
  installedAt: timestamptz("installed_at").notNull(),
  uninstalledAt: timestamptz("uninstalled_at"),
});

/** Webhook delivery log; the primary key dedupes `x-planeward-delivery`. */
export const webhookDeliveries = pgTable("webhook_deliveries", {
  deliveryId: text("delivery_id").primaryKey(),
  event: text("event").notNull(),
  installationId: text("installation_id").notNull(),
  receivedAt: timestamptz("received_at").notNull().defaultNow(),
});

/**
 * The app's channels, from signed `app.channel_added` webhooks and verified
 * experience tokens. Dashboard routes accept a `channelId` only when it is
 * listed here for the viewer's installation.
 */
export const appChannels = pgTable(
  "app_channels",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    /** From `app.channel_added`; null when only seen in a token. */
    name: text("name"),
    addedAt: timestamptz("added_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.channelId] })]
);

export type SeriesSource = "manual" | "playlist";
export type ViewerKind = "member" | "staff";

/** A channel's video series. Everything below cascades from it. */
export const series = pgTable(
  "series",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    source: text("source").$type<SeriesSource>().notNull().default("manual"),
    playlistId: text("playlist_id"),
    /** Each video opens only once the previous one is watched. */
    sequential: boolean("sequential").notNull().default(false),
    /** Award the `series-<channelId>` badge on completion. */
    completionBadge: boolean("completion_badge").notNull().default(true),
    syncedAt: timestamptz("synced_at"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.channelId] })]
);

/**
 * Rows of a series go with it. Constraints are named explicitly: generated
 * names for these composite keys pass Postgres' 63-character limit.
 */
const seriesKey = (
  tableName: string,
  table: { installationId: AnyPgColumn; channelId: AnyPgColumn }
) =>
  foreignKey({
    name: `${tableName}_series_fk`,
    columns: [table.installationId, table.channelId],
    foreignColumns: [series.installationId, series.channelId],
  }).onDelete("cascade");

export const seriesSections = pgTable(
  "series_sections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    title: text("title").notNull(),
    sortOrder: integer("sort_order").notNull(),
  },
  (table) => [
    seriesKey("series_sections", table),
    index("series_sections_series_idx").on(
      table.installationId,
      table.channelId
    ),
  ]
);

export const videos = pgTable(
  "videos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    sectionId: uuid("section_id").references(() => seriesSections.id, {
      onDelete: "set null",
    }),
    youtubeId: text("youtube_id").notNull(),
    title: text("title").notNull(),
    thumbnailUrl: text("thumbnail_url").notNull(),
    /** From the Data API on import and sync; null for pasted URLs. */
    durationSeconds: integer("duration_seconds"),
    notes: text("notes").notNull().default(""),
    sortOrder: integer("sort_order").notNull(),
    /** Set by sync when the video left the playlist; progress is kept. */
    removedFromPlaylistAt: timestamptz("removed_from_playlist_at"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [
    seriesKey("videos", table),
    unique("videos_series_youtube_id_unique").on(
      table.installationId,
      table.channelId,
      table.youtubeId
    ),
  ]
);

/** One viewer's progress on one video. */
export const videoProgress = pgTable(
  "video_progress",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    viewerKind: text("viewer_kind").$type<ViewerKind>().notNull(),
    viewerId: text("viewer_id").notNull(),
    videoId: uuid("video_id")
      .notNull()
      .references(() => videos.id, { onDelete: "cascade" }),
    positionSeconds: integer("position_seconds").notNull().default(0),
    maxWatchedSeconds: integer("max_watched_seconds").notNull().default(0),
    durationSeconds: integer("duration_seconds").notNull().default(0),
    watchedAt: timestamptz("watched_at"),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "video_progress_pk",
      columns: [
        table.installationId,
        table.channelId,
        table.viewerKind,
        table.viewerId,
        table.videoId,
      ],
    }),
    seriesKey("video_progress", table),
    index("video_progress_video_idx").on(table.videoId),
  ]
);

/**
 * A viewer who finished the series. Inserted once; the request that inserts
 * it awards the badge, then sets `badgeAwardedAt`.
 */
export const seriesCompletions = pgTable(
  "series_completions",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    viewerKind: text("viewer_kind").$type<ViewerKind>().notNull(),
    viewerId: text("viewer_id").notNull(),
    completedAt: timestamptz("completed_at").notNull().defaultNow(),
    badgeAwardedAt: timestamptz("badge_awarded_at"),
  },
  (table) => [
    primaryKey({
      name: "series_completions_pk",
      columns: [
        table.installationId,
        table.channelId,
        table.viewerKind,
        table.viewerId,
      ],
    }),
    seriesKey("series_completions", table),
  ]
);

/**
 * Viewers who reported progress, with their name snapshotted from the
 * verified token, for the dashboard's members table (the app has no
 * member-read scope).
 */
export const seriesViewers = pgTable(
  "series_viewers",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    viewerKind: text("viewer_kind").$type<ViewerKind>().notNull(),
    viewerId: text("viewer_id").notNull(),
    name: text("name").notNull(),
    lastActiveAt: timestamptz("last_active_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "series_viewers_pk",
      columns: [
        table.installationId,
        table.channelId,
        table.viewerKind,
        table.viewerId,
      ],
    }),
    seriesKey("series_viewers", table),
  ]
);

export type Installation = typeof installations.$inferSelect;
export type NewInstallation = typeof installations.$inferInsert;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type AppChannel = typeof appChannels.$inferSelect;
export type Series = typeof series.$inferSelect;
export type SeriesSection = typeof seriesSections.$inferSelect;
export type Video = typeof videos.$inferSelect;
export type VideoProgress = typeof videoProgress.$inferSelect;
export type SeriesCompletion = typeof seriesCompletions.$inferSelect;
