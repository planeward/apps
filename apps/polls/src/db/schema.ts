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
} from "drizzle-orm/pg-core";

import { CREATOR_ROLES, RESULTS_VISIBILITY } from "../lib/poll-constants";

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
 * The app's own channels. Filled from the signed `app.channel_added` webhook
 * (with name and category) and backfilled from verified experience tokens
 * (id only). Dashboard routes accept a target `channelId` only if it is here.
 */
export const appChannels = pgTable(
  "app_channels",
  {
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    name: text("name"),
    categoryId: text("category_id"),
    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.installationId, table.channelId] })]
);

/** A poll in one app channel. Always scope by installationId + channelId. */
export const polls = pgTable(
  "polls",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    installationId: text("installation_id").notNull(),
    channelId: text("channel_id").notNull(),
    creatorId: text("creator_id").notNull(),
    creatorName: text("creator_name").notNull(),
    creatorRole: text("creator_role", { enum: CREATOR_ROLES }).notNull(),
    question: text("question").notNull(),
    multiple: boolean("multiple").notNull().default(false),
    /** Only for multiple choice; null means up to every option. */
    maxChoices: integer("max_choices"),
    anonymous: boolean("anonymous").notNull().default(false),
    resultsVisibility: text("results_visibility", { enum: RESULTS_VISIBILITY })
      .notNull()
      .default("always"),
    closesAt: timestamp("closes_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    pinnedAt: timestamp("pinned_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("polls_installation_channel_pinned_created_idx").on(
      table.installationId,
      table.channelId,
      table.pinnedAt,
      table.createdAt
    ),
  ]
);

export const pollOptions = pgTable(
  "poll_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pollId: uuid("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    label: text("label").notNull(),
  },
  (table) => [
    unique("poll_options_poll_position_unique").on(
      table.pollId,
      table.position
    ),
    // Target of poll_votes' composite foreign key: a vote can only name an
    // option of its own poll.
    unique("poll_options_poll_id_unique").on(table.pollId, table.id),
  ]
);

/** One voter's ballot on a poll. Retracting a vote deletes it. */
export const pollBallots = pgTable(
  "poll_ballots",
  {
    pollId: uuid("poll_id")
      .notNull()
      .references(() => polls.id, { onDelete: "cascade" }),
    voterId: text("voter_id").notNull(),
    installationId: text("installation_id").notNull(),
    voterName: text("voter_name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.pollId, table.voterId] }),
    index("poll_ballots_installation_created_idx").on(
      table.installationId,
      table.createdAt
    ),
  ]
);

/** The options on a ballot. Counts are computed from these rows. */
export const pollVotes = pgTable(
  "poll_votes",
  {
    pollId: uuid("poll_id").notNull(),
    voterId: text("voter_id").notNull(),
    optionId: uuid("option_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.pollId, table.voterId, table.optionId] }),
    foreignKey({
      name: "poll_votes_ballot_fk",
      columns: [table.pollId, table.voterId],
      foreignColumns: [pollBallots.pollId, pollBallots.voterId],
    }).onDelete("cascade"),
    foreignKey({
      name: "poll_votes_option_fk",
      columns: [table.pollId, table.optionId],
      foreignColumns: [pollOptions.pollId, pollOptions.id],
    }).onDelete("cascade"),
    index("poll_votes_poll_option_idx").on(table.pollId, table.optionId),
  ]
);

export type Installation = typeof installations.$inferSelect;
export type NewInstallation = typeof installations.$inferInsert;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type AppChannel = typeof appChannels.$inferSelect;
export type Poll = typeof polls.$inferSelect;
export type NewPoll = typeof polls.$inferInsert;
export type PollOption = typeof pollOptions.$inferSelect;
export type PollBallot = typeof pollBallots.$inferSelect;
export type PollVote = typeof pollVotes.$inferSelect;
