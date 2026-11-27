import { CircleCheckIcon, CircleDashedIcon, CircleDotIcon } from "lucide-react";

import { cn } from "@repo/ui/lib/utils";

import { STATUS_TYPE_LABEL, swatch } from "@/lib/display";
import type { StatusTypeValue } from "@/lib/task-input";

/** Small presentational pieces shared by the experience and the dashboard. */

const STATUS_TYPE_ICON = {
  TODO: CircleDashedIcon,
  IN_PROGRESS: CircleDotIcon,
  DONE: CircleCheckIcon,
} as const;

/** A status type as an icon, with its label for screen readers and on hover. */
export function StatusTypeIcon({
  type,
  className,
}: {
  type: StatusTypeValue;
  className?: string;
}) {
  const Icon = STATUS_TYPE_ICON[type];
  return (
    <Icon
      role="img"
      aria-label={STATUS_TYPE_LABEL[type]}
      className={cn("text-muted-foreground size-3.5 shrink-0", className)}
    >
      <title>{STATUS_TYPE_LABEL[type]}</title>
    </Icon>
  );
}

export function ColorDot({
  color,
  className,
}: {
  color: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full",
        swatch(color),
        className
      )}
    />
  );
}

export function ProgressBar({
  percent,
  color,
  label,
}: {
  percent: number;
  color: string;
  label: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="bg-muted h-1.5 w-full overflow-hidden rounded-full"
    >
      <div
        className={cn("h-full rounded-full transition-[width]", swatch(color))}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  return (
    <p role="alert" className="text-destructive text-sm">
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

/** A styled native `<select>`; @repo/ui has no Select component. */
export function NativeSelect({
  className,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "border-input dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full rounded-lg border bg-transparent px-2.5 text-sm outline-none focus-visible:ring-[3px] disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}
