import { sql } from "drizzle-orm";

import { getDb, members } from "@/db";

import { pendingSyncCount, type Settings } from "./levels-server";
import type { DashboardLadderJson } from "./types";

/** Members per level under the current ladder, plus hidden and pending counts. */
export async function ladderOverview(
  installationId: string,
  settings: Settings
): Promise<DashboardLadderJson> {
  const { ladder } = settings;
  const columns = ladder.map((rung, index) => {
    const next = ladder[index + 1];
    // Level 1 also holds totals below 0.
    const lower = index === 0 ? sql`true` : sql`${members.xp} >= ${rung.minXp}`;
    const upper = next ? sql`${members.xp} < ${next.minXp}` : sql`true`;
    return sql`count(*) filter (where ${members.hiddenAt} is null and ${lower} and ${upper})::int as ${sql.raw(`l${index + 1}`)}`;
  });
  const db = getDb();
  const [rows, pendingSync] = await Promise.all([
    db.execute<Record<string, number>>(
      sql`select ${sql.join(columns, sql`, `)}, count(*) filter (where ${members.hiddenAt} is not null)::int as hidden from ${members} where ${members.installationId} = ${installationId}`
    ),
    pendingSyncCount(db, installationId, settings.version),
  ]);
  const row = rows[0] ?? {};
  return {
    ladder,
    version: settings.version,
    counts: ladder.map((_, index) => Number(row[`l${index + 1}`] ?? 0)),
    hidden: Number(row.hidden ?? 0),
    pendingSync,
  };
}
