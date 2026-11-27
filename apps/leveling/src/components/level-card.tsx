import { PauseCircleIcon, TrophyIcon } from "lucide-react";

import { Badge } from "@repo/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";

import {
  formatNumber,
  formatXp,
  initials,
  relativeDay,
  SOURCE_LABELS,
} from "@/lib/format";
import { levelColor } from "@/lib/levels/ladder";
import type { MeJson } from "@/lib/types";
import type { ViewerClaims } from "@/lib/use-viewer-claims";

import { ProgressBar } from "./progress-bar";

function LevelMark({ level }: { level: number }) {
  return (
    <div
      aria-hidden
      className="flex size-14 shrink-0 items-center justify-center rounded-full text-xl font-semibold text-white tabular-nums shadow-sm"
      style={{ backgroundColor: levelColor(level) }}
    >
      {level}
    </div>
  );
}

export function LevelCard({
  me,
  claims,
}: {
  me: MeJson;
  claims: ViewerClaims | null;
}) {
  const { member } = me;

  if (!member) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Levels for members</CardTitle>
          <CardDescription>
            Staff don’t earn XP. Members level up by taking part: posting,
            getting reactions, finishing lessons and attending events.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (member.hidden) {
    return (
      <Card>
        <CardHeader className="flex flex-row items-center gap-3">
          <PauseCircleIcon
            className="text-muted-foreground size-6 shrink-0"
            aria-hidden
          />
          <div className="flex flex-col gap-1">
            <CardTitle>Your level is paused</CardTitle>
            <CardDescription>
              Your membership isn’t active right now, so your level badge and
              leaderboard spot are hidden. They come back when it’s active
              again.
            </CardDescription>
          </div>
        </CardHeader>
      </Card>
    );
  }

  const { progress } = member;
  const name = claims?.name ?? "You";

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-4">
        {claims?.avatar ? (
          <img
            src={claims.avatar}
            alt=""
            className="size-14 shrink-0 rounded-full object-cover"
          />
        ) : (
          <div
            aria-hidden
            className="bg-muted flex size-14 shrink-0 items-center justify-center rounded-full text-lg font-medium"
          >
            {initials(name)}
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <CardDescription className="truncate">{name}</CardDescription>
          <CardTitle className="text-2xl tracking-tight">
            {progress.name}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary">Level {progress.level}</Badge>
            {member.rank !== null ? (
              <Badge variant="outline">
                <TrophyIcon aria-hidden />#{member.rank}
              </Badge>
            ) : null}
          </div>
        </div>
        <LevelMark level={progress.level} />
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="font-medium tabular-nums">
              {formatXp(member.xp)}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {progress.next
                ? `${formatNumber(progress.xpToNext)} to ${progress.next.name}`
                : "Top level reached"}
            </span>
          </div>
          <ProgressBar
            value={progress.progress}
            label={
              progress.next
                ? `Progress to level ${progress.next.level}`
                : "Top level"
            }
          />
        </div>

        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="bg-muted/50 flex flex-col gap-0.5 rounded-lg p-3">
            <dt className="text-muted-foreground text-xs">Last 30 days</dt>
            <dd className="font-medium tabular-nums">
              {formatXp(member.xp30d)}
            </dd>
          </div>
          <div className="bg-muted/50 flex flex-col gap-0.5 rounded-lg p-3">
            <dt className="text-muted-foreground text-xs">Next level</dt>
            <dd className="truncate font-medium">
              {progress.next
                ? `${progress.next.level} · ${progress.next.name}`
                : "—"}
            </dd>
          </div>
        </dl>

        {member.recent.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Recent XP</h3>
            <ul className="flex flex-col divide-y text-sm">
              {member.recent.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate">
                      {SOURCE_LABELS[entry.source]}
                    </span>
                    {entry.reason ? (
                      <span className="text-muted-foreground truncate text-xs">
                        {entry.reason}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-muted-foreground text-xs">
                      {relativeDay(entry.occurredAt)}
                    </span>
                    <span className="w-14 text-right font-medium tabular-nums">
                      {entry.amount > 0 ? "+" : ""}
                      {formatNumber(entry.amount)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            No XP yet. Say hello in the community to get started.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
