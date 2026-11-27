/** Competition ranking of rows sorted by score: ties share a rank (1, 2, 2, 4). */
export function rankRows<T extends { score: number }>(
  rows: T[]
): (T & { rank: number })[] {
  let previous: { score: number; rank: number } | null = null;
  return rows.map((row, index) => {
    const rank =
      previous && previous.score === row.score ? previous.rank : index + 1;
    previous = { score: row.score, rank };
    return { ...row, rank };
  });
}
