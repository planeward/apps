import type { StoredMention } from "@/db/schema";

import { mentionToken, splitMentionTokens } from "./mentions";

/*
  The comment composer shows mentions as `@Name` and the server stores
  `@[memberId]` tokens. These convert between the two.
*/

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replace `@Name` with `@[id]` for each member picked in the composer. Longer
 * names go first, so "@Ann Lee" wins over "@Ann".
 */
export function encodeCommentMentions(
  text: string,
  picked: readonly StoredMention[]
): string {
  const byLength = [...picked].sort((a, b) => b.name.length - a.name.length);
  let encoded = text;
  for (const mention of byLength) {
    const pattern = new RegExp(
      `@${escapeRegExp(mention.name)}(?![\\p{L}\\p{N}_])`,
      "gu"
    );
    encoded = encoded.replace(pattern, mentionToken(mention.id));
  }
  return encoded;
}

/** The composer text for a stored body: `@[id]` back to `@Name`. */
export function decodeCommentMentions(
  body: string,
  mentions: readonly StoredMention[]
): string {
  const names = new Map(mentions.map((mention) => [mention.id, mention.name]));
  return splitMentionTokens(body)
    .map((part) =>
      part.kind === "text"
        ? part.text
        : names.has(part.id)
          ? `@${names.get(part.id)}`
          : mentionToken(part.id)
    )
    .join("");
}

/**
 * The `@query` being typed just before the caret, or null. A query starts
 * after whitespace or at the start and has no spaces yet.
 */
export function activeMentionQuery(
  text: string,
  caret: number
): { query: string; start: number } | null {
  const match = /(^|\s)@([\p{L}\p{N}_.-]{0,32})$/u.exec(text.slice(0, caret));
  if (!match) return null;
  return { query: match[2]!, start: caret - match[2]!.length - 1 };
}
