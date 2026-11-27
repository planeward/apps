/**
 * Gapped integer ranks. Items in a list (a status column, a project's
 * statuses, or an owner's projects) carry `rank` values spaced `GAP` apart, so an insert between
 * two neighbours takes the midpoint and touches one row. When neighbours are
 * adjacent (no integer between them), the list is reindexed.
 */
export const GAP = 1024;

export type Ordered = { id: string; rank: number };

/** Where to put an item: right after `afterId`, right before `beforeId`, or at the end. */
export type Position = { afterId?: string | null; beforeId?: string | null };

export type MovePlan = {
  /** The moved item's new rank. */
  rank: number;
  /** Other items whose rank changes (non-empty only after a reindex). */
  updates: Ordered[];
};

/** A rank strictly between two neighbours, or `null` when there is no room. */
export function rankBetween(
  previous: number | null,
  next: number | null
): number | null {
  if (previous === null && next === null) return GAP;
  if (previous === null) return next! - GAP;
  if (next === null) return previous + GAP;
  if (next - previous < 2) return null;
  return Math.floor((previous + next) / 2);
}

/** The rank for an item added at the end of `items` (sorted ascending). */
export function appendOrder(items: readonly Ordered[]): number {
  const last = items.at(-1);
  return last ? last.rank + GAP : GAP;
}

/** Evenly spaced ranks for `ids`, in order. */
export function reindex(ids: readonly string[]): Ordered[] {
  return ids.map((id, index) => ({ id, rank: (index + 1) * GAP }));
}

/**
 * Plan a move of `movingId` into `items` (the target list, sorted ascending;
 * the moving item may be in it, for a move within one column). Returns `null`
 * when `afterId`/`beforeId` isn't in the list.
 */
export function planMove(
  items: readonly Ordered[],
  movingId: string,
  position: Position
): MovePlan | null {
  const others = [...items]
    .filter((item) => item.id !== movingId)
    .sort((a, b) => a.rank - b.rank);

  let index = others.length;
  if (position.afterId) {
    const found = others.findIndex((item) => item.id === position.afterId);
    if (found === -1) return null;
    index = found + 1;
  } else if (position.beforeId) {
    const found = others.findIndex((item) => item.id === position.beforeId);
    if (found === -1) return null;
    index = found;
  }

  const previous = others[index - 1]?.rank ?? null;
  const next = others[index]?.rank ?? null;
  const rank = rankBetween(previous, next);
  if (rank !== null) return { rank, updates: [] };

  const ids = others.map((item) => item.id);
  ids.splice(index, 0, movingId);
  const reindexed = reindex(ids);
  const before = new Map(others.map((item) => [item.id, item.rank]));
  return {
    rank: reindexed.find((item) => item.id === movingId)!.rank,
    updates: reindexed.filter(
      (item) => item.id !== movingId && before.get(item.id) !== item.rank
    ),
  };
}
