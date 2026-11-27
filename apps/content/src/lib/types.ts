import type { RichContent } from "@repo/rich-text/content";

import type { Installation, WebhookDelivery } from "@/db";

import type { PageStatus } from "./page-model";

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

/** Presigned image links by upload id. They expire after an hour. */
export type PageImages = Record<string, string>;

export type PublishedPageJson = {
  revisionId: string;
  number: number;
  title: string;
  content: RichContent;
  images: PageImages;
  publishedAt: string;
  publishedByName: string;
};

/** `GET /api/page`: what members see. `status` only for editors. */
export type PageJson = {
  published: PublishedPageJson | null;
  status?: PageStatus;
};

export type DraftJson = {
  title: string;
  /** Null when nothing has been written yet. */
  content: RichContent | null;
  version: number;
  updatedAt: string | null;
  updatedByName: string | null;
  restoredFrom: number | null;
  status: PageStatus;
  images: PageImages;
  published: {
    number: number;
    publishedAt: string;
    publishedByName: string;
  } | null;
};

export type RevisionSummaryJson = {
  id: string;
  number: number;
  title: string;
  publishedAt: string;
  publishedByName: string;
  restoredFromNumber: number | null;
  /** The revision members see now. */
  current: boolean;
};

export type RevisionJson = RevisionSummaryJson & {
  content: RichContent;
  images: PageImages;
};

/** The 409 body for a write based on an old draft version. */
export type ConflictJson = {
  error: string;
  currentVersion: number;
  updatedByName: string | null;
};

export type ChannelJson = {
  channelId: string;
  name: string | null;
  status: PageStatus;
  /** The published title, or the draft's before the first publish. */
  title: string | null;
  updatedAt: string | null;
};
