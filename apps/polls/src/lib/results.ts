import type { ResultsVisibility } from "./poll-constants";
import type { PollState } from "./poll-state";

export type ResultsContext = {
  resultsVisibility: ResultsVisibility;
  state: PollState;
  /** The viewer has a ballot on this poll. */
  hasVoted: boolean;
  /** The viewer can manage this poll (staff, moderators, its creator). */
  isManager: boolean;
};

/**
 * `always`; `after_vote` once the viewer voted, the poll closed, or for a
 * manager; `after_close` once the poll closed, or for a manager.
 */
export function canSeeResults(context: ResultsContext): boolean {
  switch (context.resultsVisibility) {
    case "always":
      return true;
    case "after_vote":
      return (
        context.hasVoted || context.state === "closed" || context.isManager
      );
    case "after_close":
      return context.state === "closed" || context.isManager;
  }
}

/** Who voted for what: only on public polls, and only with the results. */
export function canSeeVoters(
  context: ResultsContext & { anonymous: boolean }
): boolean {
  return !context.anonymous && canSeeResults(context);
}

export type Tally = { optionId: string; count: number; percent: number };

/**
 * Votes per option and their share of voters (not of votes), so multiple
 * choice percentages can add up to more than 100.
 */
export function tallies(
  optionIds: readonly string[],
  counts: ReadonlyMap<string, number>,
  voterCount: number
): Tally[] {
  return optionIds.map((optionId) => {
    const count = counts.get(optionId) ?? 0;
    return {
      optionId,
      count,
      percent: voterCount > 0 ? Math.round((count / voterCount) * 100) : 0,
    };
  });
}
