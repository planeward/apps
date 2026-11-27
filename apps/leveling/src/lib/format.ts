import type { XpRules, XpSource } from "./levels/xp";

const numberFormat = new Intl.NumberFormat("en-US");

export function formatXp(xp: number): string {
  return `${numberFormat.format(xp)} XP`;
}

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}

export const SOURCE_LABELS: Record<XpSource, string> = {
  message: "Message",
  reaction: "Reaction received",
  module: "Lesson completed",
  course: "Course completed",
  event: "Event attended",
  manual: "Adjusted by staff",
};

/** What earns XP, in the order members read it. */
export function earnRows(rules: XpRules): { label: string; amount: number }[] {
  return [
    { label: "Post a message in the community", amount: rules.message },
    { label: "Get a reaction on your message", amount: rules.reaction },
    { label: "Complete a lesson", amount: rules.module },
    { label: "Finish a course", amount: rules.course },
    { label: "Attend an event", amount: rules.eventAttended },
    { label: "Attend part of an event", amount: rules.eventLeftEarly },
  ].filter((row) => row.amount > 0);
}

const relative = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

/** "today", "yesterday", "3 days ago"… */
export function relativeDay(iso: string, now = Date.now()): string {
  const days = Math.round((new Date(iso).getTime() - now) / 86_400_000);
  return relative.format(days, "day");
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
}
