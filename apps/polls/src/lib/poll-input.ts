import { z } from "zod";

import {
  MAX_CLOSE_MS,
  MAX_OPTIONS,
  MIN_CLOSE_MS,
  MIN_OPTIONS,
  OPTION_MAX,
  QUESTION_MAX,
  RESULTS_VISIBILITY,
  type ResultsVisibility,
} from "./poll-constants";

export type PollInput = {
  question: string;
  options: string[];
  multiple: boolean;
  /** Null for single choice, or multiple choice with no limit. */
  maxChoices: number | null;
  anonymous: boolean;
  resultsVisibility: ResultsVisibility;
  closesAt: Date | null;
};

export type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

const isoDate = z.iso.datetime({
  offset: true,
  error: "Pick a valid closing time.",
});

const rawSchema = z.object({
  question: z
    .string({ error: "Ask a question." })
    .trim()
    .min(1, "Ask a question.")
    .max(QUESTION_MAX, `Keep the question under ${QUESTION_MAX} characters.`),
  options: z
    .array(
      z
        .string({ error: "Each option needs a label." })
        .trim()
        .min(1, "Options can't be empty.")
        .max(OPTION_MAX, `Keep options under ${OPTION_MAX} characters.`),
      { error: "Add some options." }
    )
    .min(MIN_OPTIONS, `Add at least ${MIN_OPTIONS} options.`)
    .max(MAX_OPTIONS, `Add up to ${MAX_OPTIONS} options.`),
  multiple: z.boolean().default(false),
  maxChoices: z.number().int().nullable().optional(),
  anonymous: z.boolean().default(false),
  resultsVisibility: z.enum(RESULTS_VISIBILITY).default("always"),
  closesAt: isoDate.nullable().optional(),
});

/**
 * A closing time from 5 minutes to 1 year after `now`. Null and undefined pass
 * through (no closing time, or unchanged).
 */
export function parseClosesAt(
  value: unknown,
  now: Date
): Parsed<Date | null | undefined> {
  if (value === undefined || value === null) return { ok: true, data: value };
  const parsed = isoDate.safeParse(value);
  if (!parsed.success)
    return { ok: false, error: "Pick a valid closing time." };
  const date = new Date(parsed.data);
  const ahead = date.getTime() - now.getTime();
  if (ahead < MIN_CLOSE_MS) {
    return {
      ok: false,
      error: "Pick a closing time at least 5 minutes from now.",
    };
  }
  if (ahead > MAX_CLOSE_MS) {
    return { ok: false, error: "Pick a closing time within a year." };
  }
  return { ok: true, data: date };
}

/** Validate a new poll from a request body. */
export function parsePollInput(raw: unknown, now: Date): Parsed<PollInput> {
  const parsed = rawSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid poll.",
    };
  }
  const input = parsed.data;

  const seen = new Set<string>();
  for (const option of input.options) {
    const key = option.toLocaleLowerCase();
    if (seen.has(key)) return { ok: false, error: "Options must be unique." };
    seen.add(key);
  }

  const maxChoices = input.maxChoices ?? null;
  if (maxChoices !== null) {
    if (!input.multiple) {
      return {
        ok: false,
        error: "A pick limit only applies to multiple choice.",
      };
    }
    if (maxChoices < 2 || maxChoices > input.options.length) {
      return {
        ok: false,
        error: `Allow from 2 to ${input.options.length} picks.`,
      };
    }
  }

  const closesAt = parseClosesAt(input.closesAt, now);
  if (!closesAt.ok) return closesAt;

  return {
    ok: true,
    data: {
      question: input.question,
      options: input.options,
      multiple: input.multiple,
      maxChoices,
      anonymous: input.anonymous,
      resultsVisibility: input.resultsVisibility,
      closesAt: closesAt.data ?? null,
    },
  };
}
