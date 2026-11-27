export type PollState = "open" | "closed";

export type PollTiming = {
  closesAt: Date | null;
  closedAt: Date | null;
};

/** Closed by hand (`closedAt`) or because `closesAt` has passed. */
export function pollState(poll: PollTiming, now: Date): PollState {
  if (poll.closedAt) return "closed";
  if (poll.closesAt && poll.closesAt.getTime() <= now.getTime()) {
    return "closed";
  }
  return "open";
}

/** Close now. Null when the poll was already closed by hand. */
export function closePatch(
  poll: PollTiming,
  now: Date
): { closedAt: Date; updatedAt: Date } | null {
  if (poll.closedAt) return null;
  return { closedAt: now, updatedAt: now };
}

/**
 * Reopen. `closesAt` is the new closing time when one is given (already
 * validated as in the future), `null` to clear it, or `undefined` to keep the
 * current one, which is cleared if it has already passed: otherwise the poll
 * would close again at once.
 */
export function reopenPatch(
  poll: PollTiming,
  now: Date,
  closesAt?: Date | null
): { closedAt: null; closesAt: Date | null; updatedAt: Date } {
  const next =
    closesAt !== undefined
      ? closesAt
      : poll.closesAt && poll.closesAt.getTime() > now.getTime()
        ? poll.closesAt
        : null;
  return { closedAt: null, closesAt: next, updatedAt: now };
}

export type StateChange = {
  closed?: boolean;
  /** Already validated by `parseClosesAt`. */
  closesAt?: Date | null;
};

/**
 * The column changes for `{ closed?, closesAt? }` from a PATCH body. Closing
 * ignores `closesAt`; reopening takes it as the new closing time; `closesAt`
 * alone changes the closing time and leaves `closedAt` as it is.
 */
export function stateChangePatch(
  poll: PollTiming,
  change: StateChange,
  now: Date
): { closedAt?: Date | null; closesAt?: Date | null; updatedAt: Date } | null {
  if (change.closed === true) return closePatch(poll, now);
  if (change.closed === false) return reopenPatch(poll, now, change.closesAt);
  if (change.closesAt !== undefined) {
    return { closesAt: change.closesAt, updatedAt: now };
  }
  return null;
}
