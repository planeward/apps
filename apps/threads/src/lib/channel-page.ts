import type { ChannelPageJson } from "./types";

/** What a channel shows until its moderators set their own. */
export const DEFAULT_CHANNEL_PAGE: ChannelPageJson = {
  title: "Threads",
  description: "Start a conversation or join one.",
  custom: false,
};

export const CHANNEL_TITLE_MAX = 80;
export const CHANNEL_DESCRIPTION_MAX = 240;
