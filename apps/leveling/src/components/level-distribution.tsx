import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";

import { formatNumber } from "@/lib/format";
import { levelColor } from "@/lib/levels/ladder";
import type { DashboardLadderJson } from "@/lib/types";

/** Members per level under the saved ladder. */
export function LevelDistribution({ data }: { data: DashboardLadderJson }) {
  const total = data.counts.reduce((sum, count) => sum + count, 0);
  const max = Math.max(1, ...data.counts);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Members per level</CardTitle>
        <CardDescription>
          {formatNumber(total)} {total === 1 ? "member has" : "members have"} XP
          {data.hidden > 0
            ? `, plus ${formatNumber(data.hidden)} hidden (revoked or suspended).`
            : "."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2">
          {data.ladder.map((rung, index) => {
            const count = data.counts[index] ?? 0;
            return (
              <li
                key={index}
                className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3rem] items-center gap-3 text-sm"
              >
                <span className="truncate">
                  <span className="text-muted-foreground tabular-nums">
                    {index + 1}.
                  </span>{" "}
                  {rung.name}
                </span>
                <div className="bg-muted h-2.5 overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(count / max) * 100}%`,
                      backgroundColor: levelColor(index + 1),
                    }}
                  />
                </div>
                <span className="text-right font-medium tabular-nums">
                  {formatNumber(count)}
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
