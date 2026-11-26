/** The fixed reaction set, shared by the picker and the API. */
export const REACTION_EMOJI = ["👍", "❤️", "😂", "🎉", "😮", "🙏"] as const;

export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

export const REACTION_LABELS: Record<ReactionEmoji, string> = {
  "👍": "Thumbs up",
  "❤️": "Heart",
  "😂": "Laughing",
  "🎉": "Party",
  "😮": "Surprised",
  "🙏": "Thank you",
};
