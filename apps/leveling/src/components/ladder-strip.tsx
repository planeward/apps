import { CheckIcon } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { cn } from "@repo/ui/lib/utils";

import { formatNumber } from "@/lib/format";
import { levelColor, type Ladder } from "@/lib/levels/ladder";

/** Every level in order, with the viewer's current one marked. */
export function LadderStrip({
  ladder,
  currentLevel,
}: {
  ladder: Ladder;
  currentLevel: number | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>The ladder</CardTitle>
        <CardDescription>
          {ladder.length} levels. Each one is a badge on your profile.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
          {ladder.map((rung, index) => {
            const level = index + 1;
            const reached = currentLevel !== null && level <= currentLevel;
            const current = level === currentLevel;
            return (
              <li
                key={level}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex w-32 shrink-0 snap-start flex-col gap-1 rounded-lg border p-3",
                  current && "border-primary ring-primary/30 ring-2",
                  !reached && "opacity-60"
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="flex size-5 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                    style={{ backgroundColor: levelColor(level) }}
                  >
                    {reached && !current ? (
                      <CheckIcon className="size-3" />
                    ) : (
                      level
                    )}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    Level {level}
                  </span>
                </div>
                <span className="truncate text-sm font-medium">
                  {rung.name}
                </span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatNumber(rung.minXp)} XP
                </span>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
