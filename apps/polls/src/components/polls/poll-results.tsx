import { CheckIcon } from "lucide-react";

import { Badge } from "@repo/ui/components/badge";
import { cn } from "@repo/ui/lib/utils";

import type { PollJson } from "@/lib/types";

/** Result bars: votes and share of voters per option, the viewer's marked. */
export function PollResults({ poll }: { poll: PollJson }) {
  const mine = new Set(poll.myOptionIds);
  const top = Math.max(0, ...poll.options.map((option) => option.count ?? 0));

  return (
    <ul className="flex flex-col gap-2">
      {poll.options.map((option) => {
        const percent = option.percent ?? 0;
        const isMine = mine.has(option.id);
        const leading = top > 0 && option.count === top;
        return (
          <li key={option.id} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className={cn("break-words", leading && "font-medium")}>
                  {option.label}
                </span>
                {isMine ? (
                  <Badge variant="secondary" className="shrink-0">
                    <CheckIcon />
                    Your vote
                  </Badge>
                ) : null}
              </span>
              <span className="text-muted-foreground shrink-0 tabular-nums">
                {percent}%<span className="sr-only">, </span>
                <span className="ml-1.5 text-xs">({option.count ?? 0})</span>
              </span>
            </div>
            <div
              className="bg-muted h-2 overflow-hidden rounded-full"
              role="presentation"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none",
                  isMine ? "bg-primary" : "bg-primary/40"
                )}
                style={{ width: `${Math.min(100, percent)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Why results aren't shown yet. */
export function hiddenResultsText(poll: PollJson): string {
  return poll.resultsVisibility === "after_vote"
    ? "Results show once you vote or the poll closes."
    : "Results show when the poll closes.";
}
