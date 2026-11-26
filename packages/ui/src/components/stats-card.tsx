import type { LucideIcon } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "./card";

const numberFormat = new Intl.NumberFormat();

type StatsCardProps = {
  title: string;
  value: number;
  description?: string;
  icon: LucideIcon;
  formatValue?: (value: number) => string;
};

/** Planeward's stat tile (workbench `packages/components/src/stats-card.tsx`). */
export function StatsCard({
  title,
  value,
  description,
  icon: Icon,
  formatValue,
}: StatsCardProps) {
  return (
    <Card className="via-primary/5 bg-linear-to-br from-transparent to-transparent">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="text-muted-foreground size-5" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold tabular-nums">
          {formatValue ? formatValue(value) : numberFormat.format(value)}
        </div>
        {description ? (
          <p className="text-muted-foreground mt-1 font-mono text-xs">
            {description}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
