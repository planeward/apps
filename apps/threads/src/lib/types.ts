import type {
  Comment,
  Installation,
  StoredMention,
  Thread,
  WebhookDelivery,
} from "@/db";

/** A row after `Response.json`: dates arrive as ISO strings. */
export type Json<T> = {
  [K in keyof T]: T[K] extends Date
    ? string
    : T[K] extends Date | null
      ? string | null
      : T[K];
};

export type InstallationJson = Json<Installation>;
export type WebhookDeliveryJson = Json<WebhookDelivery>;

export type ReactionSummary = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
};

/** A thread in a list: no content, a short text preview. */
export type ThreadSummaryJson = Json<
  Omit<Thread, "content" | "mentions" | "installationId">
> & {
  authorAvatar: string | null;
  reactions: ReactionSummary[];
};

export type ImageJson = { id: string; url: string };

export type CommentJson = Json<Omit<Comment, "installationId">> & {
  authorAvatar: string | null;
  reactions: ReactionSummary[];
  images: ImageJson[];
};

export type ThreadDetailJson = Json<Omit<Thread, "installationId">> & {
  authorAvatar: string | null;
  reactions: ReactionSummary[];
  /** Presigned links for the content's images, by upload id. They expire. */
  images: Record<string, string>;
  comments: CommentJson[];
};

export type ThreadListResponse = {
  data: ThreadSummaryJson[];
  nextOffset: number | null;
};

export type MentionCandidateJson = {
  id: string;
  name: string;
  avatar: string | null;
};

export type DashboardThreadJson = Json<
  Omit<Thread, "content" | "mentions" | "installationId" | "contentText">
> & { channelName: string | null };

export type DashboardStats = {
  threads: number;
  comments: number;
  activeMembers: number;
  threadsThisWeek: number;
};

export type { StoredMention };

/** A channel's forum heading; `custom` is false while it shows the defaults. */
export type ChannelPageJson = {
  title: string;
  description: string;
  custom: boolean;
};
