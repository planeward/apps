/** Shared by the schema, the server's validation and the composer. */
export const CREATOR_ROLES = ["member", "admin"] as const;
export const RESULTS_VISIBILITY = [
  "always",
  "after_vote",
  "after_close",
] as const;

export type CreatorRole = (typeof CREATOR_ROLES)[number];
export type ResultsVisibility = (typeof RESULTS_VISIBILITY)[number];

export const QUESTION_MAX = 200;
export const OPTION_MAX = 80;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 10;
export const MIN_CLOSE_MS = 5 * 60 * 1000;
export const MAX_CLOSE_MS = 365 * 24 * 60 * 60 * 1000;
export const INTRO_MAX = 500;
