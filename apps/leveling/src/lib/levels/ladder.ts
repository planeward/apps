import { z } from "zod";

import type { CommunityBadgeWrite } from "@planeward/sdk/server";

import { ANNOUNCE_TEMPLATE_MAX } from "./announce";

/**
 * One rung of the ladder. Level numbers are 1-based positions.
 * `announceMessage`, when set, is posted instead of the level-up template.
 */
export type LadderLevel = {
  name: string;
  minXp: number;
  announceMessage?: string;
};
export type Ladder = LadderLevel[];

/** Planeward allows 50 badges per app; the ladder uses at most 20. */
export const MAX_LEVELS = 20;
export const MAX_LEVEL_NAME = 40;
export const MAX_MIN_XP = 10_000_000;

export const DEFAULT_LADDER: Ladder = [
  { name: "Newcomer", minXp: 0 },
  { name: "Member", minXp: 5 },
  { name: "Regular", minXp: 20 },
  { name: "Contributor", minXp: 65 },
  { name: "Enthusiast", minXp: 155 },
  { name: "Expert", minXp: 515 },
  { name: "Veteran", minXp: 2015 },
  { name: "Champion", minXp: 8015 },
  { name: "Legend", minXp: 33015 },
];

/** Badge colors by level, low to high. */
const LEVEL_COLORS = [
  "#94a3b8",
  "#64748b",
  "#22c55e",
  "#16a34a",
  "#06b6d4",
  "#0ea5e9",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#a855f7",
  "#d946ef",
  "#ec4899",
  "#f43f5e",
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#eab308",
  "#ca8a04",
  "#b45309",
  "#7c2d12",
] as const;

export const ladderSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(MAX_LEVEL_NAME),
      minXp: z.number().int().min(0).max(MAX_MIN_XP),
      announceMessage: z
        .string()
        .trim()
        .max(
          ANNOUNCE_TEMPLATE_MAX,
          `Keep level messages under ${ANNOUNCE_TEMPLATE_MAX} characters.`
        )
        .optional()
        .transform((value) => value || undefined),
    })
  )
  .min(1, "The ladder needs at least one level.")
  .max(MAX_LEVELS, `The ladder can have at most ${MAX_LEVELS} levels.`)
  .superRefine((levels, ctx) => {
    if (levels[0] && levels[0].minXp !== 0) {
      ctx.addIssue({
        code: "custom",
        path: [0, "minXp"],
        message: "Level 1 starts at 0 XP.",
      });
    }
    for (let index = 1; index < levels.length; index += 1) {
      if (levels[index]!.minXp <= levels[index - 1]!.minXp) {
        ctx.addIssue({
          code: "custom",
          path: [index, "minXp"],
          message: `Level ${index + 1} needs more XP than level ${index}.`,
        });
      }
    }
    const names = new Set<string>();
    levels.forEach((level, index) => {
      const name = level.name.toLowerCase();
      if (names.has(name)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "name"],
          message: `"${level.name}" is used twice.`,
        });
      }
      names.add(name);
    });
  });

/** A stored ladder, or the default when it is missing or invalid. */
export function parseLadder(value: unknown): Ladder {
  const parsed = ladderSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_LADDER;
}

/** The 1-based level for an XP total. Negative totals count as 0. */
export function levelForXp(ladder: Ladder, xp: number): number {
  let level = 1;
  ladder.forEach((rung, index) => {
    if (xp >= rung.minXp) level = index + 1;
  });
  return level;
}

export type LevelProgress = {
  level: number;
  name: string;
  minXp: number;
  next: { level: number; name: string; minXp: number } | null;
  /** XP still needed for the next level, 0 at the top. */
  xpToNext: number;
  /** 0..1 through the current level, 1 at the top. */
  progress: number;
};

export function levelProgress(ladder: Ladder, xp: number): LevelProgress {
  const level = levelForXp(ladder, xp);
  const current = ladder[level - 1]!;
  const nextRung = ladder[level];
  if (!nextRung) {
    return {
      level,
      name: current.name,
      minXp: current.minXp,
      next: null,
      xpToNext: 0,
      progress: 1,
    };
  }
  const span = nextRung.minXp - current.minXp;
  const into = Math.max(0, xp - current.minXp);
  return {
    level,
    name: current.name,
    minXp: current.minXp,
    next: { level: level + 1, name: nextRung.name, minXp: nextRung.minXp },
    xpToNext: Math.max(0, nextRung.minXp - xp),
    progress: Math.min(1, into / span),
  };
}

export function levelBadgeKey(level: number): string {
  return `level-${level}`;
}

export function levelColor(level: number): string {
  return LEVEL_COLORS[(level - 1) % LEVEL_COLORS.length]!;
}

/** The Planeward badge for a level of this ladder. */
export function levelBadge(ladder: Ladder, level: number): CommunityBadgeWrite {
  const rung = ladder[level - 1];
  if (!rung) throw new RangeError(`The ladder has no level ${level}.`);
  return {
    key: levelBadgeKey(level),
    name: rung.name,
    color: levelColor(level),
    description: `Level ${level}: ${rung.minXp.toLocaleString("en-US")}+ XP.`,
  };
}

/**
 * Changes when anything Planeward shows for the badge changes, so a stored
 * fingerprint tells whether the badge needs another upsert.
 */
export function badgeFingerprint(badge: CommunityBadgeWrite): string {
  return JSON.stringify([
    badge.key,
    badge.name,
    badge.color,
    badge.description,
  ]);
}
