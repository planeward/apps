import { useState } from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { cn } from "@repo/ui/lib/utils";

import { formatNumber, initials } from "@/lib/format";
import { levelColor } from "@/lib/levels/ladder";
import { useLeaderboard } from "@/lib/queries";
import type { LeaderboardPeriod, LeaderboardRowJson } from "@/lib/types";

function Row({
  row,
  isViewer,
}: {
  row: LeaderboardRowJson;
  isViewer: boolean;
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-md px-2 py-2",
        isViewer && "bg-primary/5"
      )}
    >
      <span className="text-muted-foreground w-7 shrink-0 text-right text-sm font-medium tabular-nums">
        {row.rank}
      </span>
      <div
        aria-hidden
        className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium"
      >
        {initials(row.name)}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">
          {row.name}
          {isViewer ? (
            <span className="text-muted-foreground font-normal"> (you)</span>
          ) : null}
        </span>
        <span className="text-muted-foreground flex items-center gap-1.5 truncate text-xs">
          <span
            aria-hidden
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: levelColor(row.level) }}
          />
          Level {row.level} · {row.levelName}
        </span>
      </div>
      <span className="shrink-0 text-sm font-medium tabular-nums">
        {formatNumber(row.xp)} XP
      </span>
    </li>
  );
}

export function LeaderboardCard({
  viewerMemberId,
}: {
  viewerMemberId: string | null;
}) {
  const [period, setPeriod] = useState<LeaderboardPeriod>("all");
  const result = useLeaderboard(period);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>Leaderboard</CardTitle>
          <CardDescription>
            {period === "all"
              ? "Total XP since the app was added."
              : "XP earned in the last 30 days."}
          </CardDescription>
        </div>
        <Tabs
          value={period}
          onValueChange={(value) => setPeriod(value as LeaderboardPeriod)}
        >
          <TabsList>
            <TabsTrigger value="all">All-time</TabsTrigger>
            <TabsTrigger value="30d">30 days</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        {result.isPending ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : result.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {result.error.message}
          </p>
        ) : result.data.rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {period === "all"
              ? "Nobody has earned XP yet."
              : "No XP earned in the last 30 days."}
          </p>
        ) : (
          <ol
            className={cn(
              "flex flex-col gap-0.5",
              result.isPlaceholderData && "opacity-60"
            )}
          >
            {result.data.rows.map((row) => (
              <Row
                key={row.memberId}
                row={row}
                isViewer={row.memberId === viewerMemberId}
              />
            ))}
            {result.data.me ? (
              <>
                <li
                  aria-hidden
                  className="text-muted-foreground px-2 text-center text-xs"
                >
                  ⋯
                </li>
                <Row row={result.data.me} isViewer />
              </>
            ) : null}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
