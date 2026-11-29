import type { Installation, WebhookDelivery } from "@/db";

import type { AnnounceErrorCode, AnnounceSettings } from "./levels/announce";
import type { Ladder, LevelProgress } from "./levels/ladder";
import type { XpRules, XpSource } from "./levels/xp";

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

export type LeaderboardPeriod = "all" | "30d";

export type XpEntryJson = {
  id: string;
  source: XpSource;
  amount: number;
  occurredAt: string;
  reason: string | null;
};

/** `GET /api/me`. `member` is null for staff, who don't earn XP. */
export type MeJson = {
  member: {
    memberId: string;
    xp: number;
    xp30d: number;
    rank: number | null;
    hidden: boolean;
    progress: LevelProgress;
    recent: XpEntryJson[];
  } | null;
  ladder: Ladder;
  rules: XpRules;
};

export type LeaderboardRowJson = {
  rank: number;
  memberId: string;
  name: string;
  xp: number;
  level: number;
  levelName: string;
};

export type LeaderboardJson = {
  period: LeaderboardPeriod;
  rows: LeaderboardRowJson[];
  /** The viewer's own row when they're outside the top rows. */
  me: LeaderboardRowJson | null;
};

export type LadderJson = { ladder: Ladder; rules: XpRules };

export type DashboardLadderJson = {
  ladder: Ladder;
  version: number;
  /** Members (not hidden) per level, index 0 = level 1. */
  counts: number[];
  hidden: number;
  /** Members whose badge still needs a re-check after a ladder edit. */
  pendingSync: number;
};

export type DashboardMemberJson = {
  memberId: string;
  name: string;
  username: string | null;
  status: "ACTIVE" | "SUSPENDED" | "REVOKED";
  xp: number;
  level: number;
  levelName: string;
  hidden: boolean;
};

export type DashboardMembersJson = {
  rows: DashboardMemberJson[];
  total: number;
  offset: number;
  limit: number;
};

export type AnnounceChannelJson = { id: string; name: string };

/** `GET|PUT /api/dashboard/announce`. */
export type DashboardAnnounceJson = {
  settings: AnnounceSettings;
  /** Text channels `@everyone` can view, where messages can go. */
  channels: AnnounceChannelJson[];
  /** Why the channel list couldn't be read, if it couldn't. */
  listError: string | null;
  lastError: { code: AnnounceErrorCode; at: string } | null;
};

/** `POST /api/dashboard/announce/test`. */
export type AnnounceTestJson =
  | { posted: true; body: string }
  | { posted: false; code: AnnounceErrorCode | null; error: string };

export type SyncResultJson = {
  phase: "badges" | "members";
  processed: number;
  remaining: number;
};
