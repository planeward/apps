import type { Installation, WebhookDelivery } from "@/db";

import type { PollJson } from "./poll-view";

export type { PollJson, PollOptionJson } from "./poll-view";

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

export type PollListResponse = {
  data: PollJson[];
  nextOffset: number | null;
  rights: { create: boolean };
};

/** A poll on the dashboard, with its channel's name when known. */
export type DashboardPollJson = PollJson & { channelName: string | null };

export type DashboardPollListResponse = {
  data: DashboardPollJson[];
  nextOffset: number | null;
};

export type DashboardStats = {
  polls: number;
  openPolls: number;
  ballots30d: number;
  voters30d: number;
};

/** One of the app's own channels, where polls live. */
export type AppChannelJson = {
  id: string;
  name: string | null;
  polls: number;
  openPolls: number;
};

/** A text channel an announcement can be posted to. */
export type AnnounceTargetJson = { id: string; name: string };

export type DashboardChannelsResponse = {
  data: {
    appChannels: AppChannelJson[];
    targets: AnnounceTargetJson[];
    /** Why the community's channels couldn't be listed, if they couldn't. */
    listError: string | null;
  };
};

/** Who picked one option: up to 50 names, earliest voters first. */
export type OptionVotersJson = {
  optionId: string;
  label: string;
  count: number;
  voters: { name: string }[];
};
