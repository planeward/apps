import type { CreatorRole, ResultsVisibility } from "./poll-constants";
import { pollState, type PollState } from "./poll-state";
import { canSeeResults, canSeeVoters, tallies } from "./results";

export type PollRecord = {
  id: string;
  channelId: string;
  creatorId: string;
  creatorName: string;
  creatorRole: CreatorRole;
  question: string;
  multiple: boolean;
  maxChoices: number | null;
  anonymous: boolean;
  resultsVisibility: ResultsVisibility;
  closesAt: Date | null;
  closedAt: Date | null;
  pinnedAt: Date | null;
  createdAt: Date;
};

export type PollOptionRecord = { id: string; label: string; position: number };

export type PollOptionJson = {
  id: string;
  label: string;
  /** Null when the viewer can't see results yet. */
  count: number | null;
  /** Share of voters, 0–100. Null when results are hidden. */
  percent: number | null;
};

/** A poll as one viewer may see it. Never carries other voters' ids. */
export type PollJson = {
  id: string;
  channelId: string;
  question: string;
  multiple: boolean;
  maxChoices: number | null;
  anonymous: boolean;
  resultsVisibility: ResultsVisibility;
  closesAt: string | null;
  closedAt: string | null;
  pinnedAt: string | null;
  createdAt: string;
  creatorName: string;
  creatorRole: CreatorRole;
  state: PollState;
  options: PollOptionJson[];
  /** Null when results are hidden. */
  voterCount: number | null;
  /** The viewer's own picks only. */
  myOptionIds: string[];
  resultsVisible: boolean;
  votersVisible: boolean;
  canVote: boolean;
  canManage: boolean;
  canPin: boolean;
  isMine: boolean;
};

export type PollViewer = {
  /** May vote, manage or pin this poll. */
  rights: { vote: boolean; manage: boolean; pin: boolean };
  /** Sees results regardless of the visibility setting (managers, staff). */
  isManager: boolean;
  /** The viewer created this poll. */
  isMine: boolean;
};

export type PollViewInput = {
  poll: PollRecord;
  /** Sorted by position. */
  options: readonly PollOptionRecord[];
  counts: ReadonlyMap<string, number>;
  voterCount: number;
  myOptionIds: readonly string[];
  viewer: PollViewer;
  now: Date;
};

/**
 * Shape a poll for one viewer. Hidden results are stripped here, on the
 * server: counts, percentages and the voter count are null.
 */
export function toPollJson({
  poll,
  options,
  counts,
  voterCount,
  myOptionIds,
  viewer,
  now,
}: PollViewInput): PollJson {
  const state = pollState(poll, now);
  const context = {
    resultsVisibility: poll.resultsVisibility,
    state,
    hasVoted: myOptionIds.length > 0,
    isManager: viewer.isManager,
  };
  const resultsVisible = canSeeResults(context);
  const votersVisible = canSeeVoters({ ...context, anonymous: poll.anonymous });
  const tally = new Map(
    tallies(
      options.map((option) => option.id),
      counts,
      voterCount
    ).map((entry) => [entry.optionId, entry])
  );

  return {
    id: poll.id,
    channelId: poll.channelId,
    question: poll.question,
    multiple: poll.multiple,
    maxChoices: poll.maxChoices,
    anonymous: poll.anonymous,
    resultsVisibility: poll.resultsVisibility,
    closesAt: poll.closesAt?.toISOString() ?? null,
    closedAt: poll.closedAt?.toISOString() ?? null,
    pinnedAt: poll.pinnedAt?.toISOString() ?? null,
    createdAt: poll.createdAt.toISOString(),
    creatorName: poll.creatorName,
    creatorRole: poll.creatorRole,
    state,
    options: options.map((option) => ({
      id: option.id,
      label: option.label,
      count: resultsVisible ? (tally.get(option.id)?.count ?? 0) : null,
      percent: resultsVisible ? (tally.get(option.id)?.percent ?? 0) : null,
    })),
    voterCount: resultsVisible ? voterCount : null,
    myOptionIds: [...myOptionIds],
    resultsVisible,
    votersVisible,
    canVote: viewer.rights.vote && state === "open",
    canManage: viewer.rights.manage,
    canPin: viewer.rights.pin,
    isMine: viewer.isMine,
  };
}
