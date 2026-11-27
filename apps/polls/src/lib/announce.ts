/** Planeward's limit on a message body. */
export const MESSAGE_MAX = 4000;

/**
 * Make user text inert in a Planeward message: no member mentions (`@[id]`),
 * channel links (`#[id]`) or `@everyone`. Backslashes are doubled first, so a
 * user's own `\` can't cancel the escape that follows.
 */
export function escapeMessageText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/@\[/g, "\\@[")
    .replace(/#\[/g, "\\#[")
    .replace(/@everyone/gi, (match) => `\\${match}`);
}

export type AnnouncedPoll = {
  question: string;
  options: readonly string[];
  multiple: boolean;
  maxChoices: number | null;
  closesAt: Date | null;
  /** The name of the poll's own channel, when known. */
  channelName: string | null;
};

/**
 * Where to vote, in plain text. A `#[channelId]` link isn't used: the local
 * emulator shows message bodies as raw text, so it couldn't be checked.
 */
function channelText(name: string | null): string {
  return name ? `the #${escapeMessageText(name)} channel` : "the Polls channel";
}

function pickText(poll: AnnouncedPoll): string {
  if (!poll.multiple) return "Pick one";
  return poll.maxChoices ? `Pick up to ${poll.maxChoices}` : "Pick any";
}

/**
 * The message "Announce this poll" posts: the optional intro, the question,
 * its options and where to vote. All user text is escaped; the result is at
 * most `MESSAGE_MAX` characters.
 */
export function announcementBody(
  poll: AnnouncedPoll,
  options: { intro?: string; now?: Date } = {}
): string {
  const lines: string[] = [];
  const intro = options.intro?.trim();
  if (intro) lines.push(escapeMessageText(intro), "");
  lines.push(`**Poll: ${escapeMessageText(poll.question)}**`, "");
  for (const option of poll.options) {
    lines.push(`- ${escapeMessageText(option)}`);
  }
  lines.push("");
  const now = options.now ?? new Date();
  const closes =
    poll.closesAt && poll.closesAt.getTime() > now.getTime()
      ? ` before ${poll.closesAt.toUTCString().replace(":00 GMT", " UTC")}`
      : "";
  lines.push(`${pickText(poll)} in ${channelText(poll.channelName)}${closes}.`);

  const body = lines.join("\n");
  if (body.length <= MESSAGE_MAX) return body;
  // Unreachable with the input limits, but never send an oversized body.
  // Don't end on half an escape.
  return `${body.slice(0, MESSAGE_MAX - 1).replace(/\\+$/, "")}…`;
}
