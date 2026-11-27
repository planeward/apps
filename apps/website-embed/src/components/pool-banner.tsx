import { AlertTriangleIcon } from "lucide-react";

import type { PoolHealth } from "@/lib/codes";

/** Staff warning when a channel's code pool runs low or out. */
export function PoolBanner({ pool }: { pool: PoolHealth | null }) {
  if (!pool || pool.level === "ok") return null;
  const empty = pool.level === "empty";
  return (
    <div
      role="status"
      className={
        empty
          ? "border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-3 text-sm"
          : "flex items-start gap-2 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-800 dark:border-yellow-600 dark:bg-yellow-400/5 dark:text-yellow-300"
      }
    >
      <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        {empty
          ? "No access codes left. Members who haven't claimed one see “No codes right now” until you import more."
          : `Only ${pool.available} access ${pool.available === 1 ? "code" : "codes"} left (warning at ${pool.threshold}). Import more from the dashboard.`}
      </p>
    </div>
  );
}
