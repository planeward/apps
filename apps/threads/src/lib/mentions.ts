import type { StoredMention } from "@/db/schema";

/** Mentions counted per post; the rest stay as text. */
export const MAX_MENTIONS = 10;

/**
 * Comment mention tokens: `@[memberId]`, the format Planeward's community chat
 * stores. Ids are Planeward membership ids.
 */
const MENTION_TOKEN = /@\[([A-Za-z0-9_-]{1,64})\]/g;

/** `@[memberId]` for a comment body. */
export function mentionToken(memberId: string): string {
  return `@[${memberId}]`;
}

/** Distinct member ids mentioned in a markdown comment, in order. */
export function commentMentionIds(body: string): string[] {
  return [...new Set([...body.matchAll(MENTION_TOKEN)].map((m) => m[1]!))];
}

/** Split a comment body into text and mention tokens, for rendering. */
export function splitMentionTokens(
  body: string
): ({ kind: "text"; text: string } | { kind: "mention"; id: string })[] {
  const parts: (
    { kind: "text"; text: string } | { kind: "mention"; id: string }
  )[] = [];
  let last = 0;
  for (const match of body.matchAll(MENTION_TOKEN)) {
    if (match.index > last) {
      parts.push({ kind: "text", text: body.slice(last, match.index) });
    }
    parts.push({ kind: "mention", id: match[1]! });
    last = match.index + match[0].length;
  }
  if (last < body.length) parts.push({ kind: "text", text: body.slice(last) });
  return parts;
}

/**
 * Look up the first `MAX_MENTIONS` ids with Planeward and keep the active
 * members, with the name Planeward reports. `getMember` resolves to `null` for
 * an id that isn't an active member of the viewer's community.
 */
export async function resolveMentions(
  ids: readonly string[],
  getMember: (id: string) => Promise<StoredMention | null>
): Promise<StoredMention[]> {
  const results = await Promise.all(
    ids.slice(0, MAX_MENTIONS).map((id) => getMember(id).catch(() => null))
  );
  return results.filter((member): member is StoredMention => member !== null);
}

/** Members in `next` who weren't in `previous`: the ones an edit newly mentions. */
export function addedMentions(
  previous: readonly StoredMention[],
  next: readonly StoredMention[]
): StoredMention[] {
  const before = new Set(previous.map((mention) => mention.id));
  return next.filter((mention) => !before.has(mention.id));
}
