import type { Installation, WebhookDelivery } from "@/db";

import type {
  CodeStatus,
  CodeViewState,
  HolderKind,
  PoolCounts,
  PoolHealth,
} from "./codes";
import type { FramabilityResult } from "./framability";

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

export type EmbedConfigJson = {
  title: string;
  description: string;
  url: string;
  mode: "embed" | "launch";
  codesEnabled: boolean;
  lowPoolThreshold: number;
  framability: FramabilityResult | null;
  updatedAt: string;
};

/** `GET /api/embed`: what the viewer's channel shows. */
export type EmbedViewJson = {
  config: EmbedConfigJson | null;
  code: { state: CodeViewState; value: string | null };
  /** Admins only. */
  pool: PoolHealth | null;
  canConfigure: boolean;
};

export type ChannelSummaryJson = {
  channelId: string;
  name: string | null;
  config: {
    title: string;
    url: string;
    mode: "embed" | "launch";
    codesEnabled: boolean;
    verdict: FramabilityResult["verdict"] | null;
  } | null;
  counts: PoolCounts & { lapsed: number };
  pool: PoolHealth | null;
};

export type DashboardJson = {
  installation: InstallationJson | null;
  deliveries: WebhookDeliveryJson[];
  channels: ChannelSummaryJson[];
};

export type AccessCodeRowJson = {
  id: string;
  codeMasked: string;
  status: CodeStatus;
  /** Claimed, but the holder's membership is suspended or revoked. */
  lapsed: boolean;
  memberId: string | null;
  memberName: string | null;
  holderKind: HolderKind | null;
  claimedAt: string | null;
  assignedBy: string | null;
  revokedAt: string | null;
  revokedReason: string | null;
  createdAt: string;
};

export type CodeListJson = {
  data: AccessCodeRowJson[];
  nextOffset: number | null;
  pool: PoolHealth;
};

export type ImportResultJson = {
  added: number;
  /** Repeated within the pasted text. */
  duplicates: number;
  /** Already in the channel's pool. */
  existing: number;
  invalid: { line: number; value: string; reason: string }[];
};

export type MemberOptionJson = {
  id: string;
  name: string;
  avatar: string | null;
};
