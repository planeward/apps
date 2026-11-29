import { z } from "zod";

import type { Ladder } from "./ladder";

/**
 * Level-up messages in a chat channel: settings, and the message body. Pure,
 * so the dashboard preview and the server render the same text.
 */

/** Planeward's limit on a message body. */
export const MESSAGE_MAX = 4000;
/** Limit on the staff template and on each level's own message. */
export const ANNOUNCE_TEMPLATE_MAX = 1000;
export const DEFAULT_ANNOUNCE_TEMPLATE =
  "🎉 {member} reached level {level}: {levelName}!";
export const DEFAULT_ANNOUNCE_MIN_LEVEL = 2;
/** Level 1 is where everyone starts, so the lowest "from level" is 2. */
export const MIN_ANNOUNCE_LEVEL = 2;

export const ANNOUNCE_PLACEHOLDERS = [
  { key: "member", label: "Member (mention or name)" },
  { key: "name", label: "Member's name" },
  { key: "level", label: "Level number" },
  { key: "levelName", label: "Level name" },
  { key: "xp", label: "Member's XP" },
] as const;

export type AnnouncePlaceholder = (typeof ANNOUNCE_PLACEHOLDERS)[number]["key"];

export type AnnounceSettings = {
  enabled: boolean;
  channelId: string | null;
  template: string;
  /** `{member}` mentions the member (`@[id]`) instead of naming them. */
  mention: boolean;
  /** No message for levels below this one. */
  minLevel: number;
};

export const DEFAULT_ANNOUNCE: AnnounceSettings = {
  enabled: false,
  channelId: null,
  template: DEFAULT_ANNOUNCE_TEMPLATE,
  mention: true,
  minLevel: DEFAULT_ANNOUNCE_MIN_LEVEL,
};

export const announceSettingsSchema = z
  .object({
    enabled: z.boolean(),
    channelId: z.string().trim().min(1).max(128).nullable(),
    template: z
      .string()
      .trim()
      .min(1, "Write a message.")
      .max(
        ANNOUNCE_TEMPLATE_MAX,
        `Keep the message under ${ANNOUNCE_TEMPLATE_MAX} characters.`
      ),
    mention: z.boolean(),
    minLevel: z.number().int().min(MIN_ANNOUNCE_LEVEL).max(20),
  })
  .refine((value) => !value.enabled || value.channelId !== null, {
    path: ["channelId"],
    message: "Pick a channel.",
  });

/**
 * Why the last level-up message couldn't be posted. Each one needs staff to
 * fix something, so it's kept (and shown on the dashboard) until a message
 * goes through or the channel changes.
 */
export type AnnounceErrorCode =
  /** 403: `@everyone` can view the channel but can't send messages. */
  | "cannot_send"
  /** 404: the channel is gone, or `@everyone` can't view it. */
  | "channel_not_found"
  /** The installation didn't grant `COMMUNITY_MESSAGES_WRITE`. */
  | "missing_scope"
  /** 400: Planeward rejected the body. */
  | "rejected";

/** The error code for a failed post, or null when a retry could succeed. */
export function announceErrorCode(error: {
  status: number;
  missingScope?: string;
}): AnnounceErrorCode | null {
  if (error.missingScope) return "missing_scope";
  if (error.status === 403) return "cannot_send";
  if (error.status === 404) return "channel_not_found";
  if (error.status === 400) return "rejected";
  return null;
}

/**
 * Make user text inert in a Planeward message: no member mentions (`@[id]`),
 * channel links (`#[id]`) or `@everyone`. Backslashes are doubled first, so a
 * name's own `\` can't cancel the escape that follows.
 */
export function escapeMessageText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/@\[/g, "\\@[")
    .replace(/#\[/g, "\\#[")
    .replace(/@everyone/gi, (match) => `\\${match}`);
}

/**
 * Drop `@everyone` and `@here` so a message can't address the whole
 * community. An escaped one (an odd run of backslashes before it) is plain
 * text already and stays; an even run escapes only the backslashes.
 */
export function stripMassMentions(text: string): string {
  return text.replace(
    /(?<![\w\\])(\\*)@(?:everyone|here)(?!\w)/gi,
    (match, slashes: string) => (slashes.length % 2 === 1 ? match : slashes)
  );
}

/** Cap at `MESSAGE_MAX`, never ending on half an escape or half an emoji. */
function capBody(body: string): string {
  if (body.length <= MESSAGE_MAX) return body;
  return `${body
    .slice(0, MESSAGE_MAX - 1)
    .replace(/[\uD800-\uDBFF]$/, "")
    .replace(/\\+$/, "")}…`;
}

export type AnnouncedMember = {
  /** `CommunityMembership.id`, as in webhooks (`memberId`) and tokens (`sub`). */
  id: string;
  name: string;
  xp: number;
};

/** The template for a level: its own message when set, else `template`. */
export function templateForLevel(
  ladder: Ladder,
  level: number,
  template: string
): string {
  return ladder[level - 1]?.announceMessage?.trim() || template;
}

/**
 * The message for `member` reaching `level`. Staff text is used as written,
 * minus `@everyone` / `@here`; the member's name and the level name are
 * escaped. Unknown placeholders stay as typed. At most `MESSAGE_MAX`
 * characters; empty when nothing is left to post.
 */
export function renderAnnouncement(input: {
  template: string;
  ladder: Ladder;
  level: number;
  member: AnnouncedMember;
  mention: boolean;
}): string {
  const { ladder, level, member, mention } = input;
  const name = escapeMessageText(member.name);
  const values: Record<AnnouncePlaceholder, string> = {
    member: mention ? `@[${member.id}]` : name,
    name,
    level: String(level),
    levelName: escapeMessageText(ladder[level - 1]?.name ?? `Level ${level}`),
    xp: member.xp.toLocaleString("en-US"),
  };
  const template = templateForLevel(ladder, level, input.template);
  const body = template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.hasOwn(values, key) ? values[key as AnnouncePlaceholder] : match
  );
  // Stripped after filling in too: `@{name}` with a member named "here".
  return capBody(stripMassMentions(body)).trim();
}

/**
 * The channel to post a level-up to, or null when no message is due:
 * messages are off, no channel is picked or the level is below `minLevel`.
 * `level` must come from a genuine level-up (the level-up notification's
 * decision in `planMemberSync`).
 */
export function announceChannel(
  settings: AnnounceSettings,
  level: number
): string | null {
  if (!settings.enabled || !settings.channelId) return null;
  if (level < Math.max(settings.minLevel, MIN_ANNOUNCE_LEVEL)) return null;
  return settings.channelId;
}

/**
 * The chat message for a genuine level-up, or null when none is due (see
 * `announceChannel`) or the body is empty.
 */
export function levelUpAnnouncement(
  settings: AnnounceSettings,
  ladder: Ladder,
  level: number,
  member: AnnouncedMember
): { channelId: string; body: string } | null {
  const channelId = announceChannel(settings, level);
  if (!channelId) return null;
  const body = renderAnnouncement({
    template: settings.template,
    ladder,
    level,
    member,
    mention: settings.mention,
  });
  return body ? { channelId, body } : null;
}
