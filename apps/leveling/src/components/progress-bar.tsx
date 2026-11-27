import { cn } from "@repo/ui/lib/utils";

export function ProgressBar({
  value,
  label,
  className,
}: {
  /** 0..1 */
  value: number;
  label: string;
  className?: string;
}) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn(
        "bg-muted h-2 w-full overflow-hidden rounded-full",
        className
      )}
    >
      <div
        className="bg-primary h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
