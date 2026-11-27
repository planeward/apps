export type BallotRules = {
  multiple: boolean;
  maxChoices: number | null;
};

export type BallotResult =
  { ok: true; optionIds: string[] } | { ok: false; error: string };

/**
 * Check a voter's picks against the poll: one pick for single choice, up to
 * `maxChoices` (or every option) for multiple choice, and only this poll's
 * options. Repeated ids count once.
 */
export function validateBallot(
  rules: BallotRules,
  optionIds: readonly string[],
  pollOptionIds: readonly string[]
): BallotResult {
  const picks = [...new Set(optionIds)];
  if (picks.length === 0) return { ok: false, error: "Pick an option." };

  const valid = new Set(pollOptionIds);
  if (picks.some((id) => !valid.has(id))) {
    return { ok: false, error: "That option isn't in this poll." };
  }

  if (!rules.multiple && picks.length > 1) {
    return { ok: false, error: "Pick one option." };
  }
  const max = rules.maxChoices ?? pollOptionIds.length;
  if (picks.length > max) {
    return {
      ok: false,
      error: `Pick up to ${max} option${max === 1 ? "" : "s"}.`,
    };
  }
  return { ok: true, optionIds: picks };
}
