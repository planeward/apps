import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";

import { earnRows, formatNumber } from "@/lib/format";
import type { XpRules } from "@/lib/levels/xp";

export function EarnCard({ rules }: { rules: XpRules }) {
  const rows = earnRows(rules);
  return (
    <Card>
      <CardHeader>
        <CardTitle>How to earn XP</CardTitle>
        <CardDescription>
          {rules.chatDailyCap > 0
            ? `Messages and reactions count for up to ${formatNumber(rules.chatDailyCap)} XP a day (UTC).`
            : "Every bit of activity counts."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nothing earns XP right now.
          </p>
        ) : (
          <ul className="flex flex-col divide-y text-sm">
            {rows.map((row) => (
              <li
                key={row.label}
                className="flex items-center justify-between gap-3 py-2"
              >
                <span>{row.label}</span>
                <span className="font-medium tabular-nums">
                  +{formatNumber(row.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-muted-foreground mt-3 text-xs">
          Deleted messages and removed reactions take their XP back.
        </p>
      </CardContent>
    </Card>
  );
}
