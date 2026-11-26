import { cn } from "@repo/ui/lib/utils";

/*
  Planeward's community mention chip (workbench `channels/mention-chip.tsx`).
  Inline with no vertical padding, so a chip never changes the line height;
  `box-decoration-clone` keeps the pill shape when a long name wraps. The
  community accent defaults to the primary ink, which is all an app iframe
  gets.
*/
const chipClassName = "rounded-sm box-decoration-clone px-0.5 font-medium";

export const mentionChipClassName = cn(
  chipClassName,
  "bg-primary/10 text-primary"
);

/** The viewer's own mention. Ink on amber reads in any theme. */
export const selfMentionChipClassName = cn(
  chipClassName,
  "bg-amber-500/30 font-semibold text-foreground"
);

export const unknownMentionChipClassName = cn(
  chipClassName,
  "bg-muted text-muted-foreground"
);

export function MentionChip({
  name,
  self = false,
  className,
}: {
  /** `null` when the member is unknown. */
  name: string | null;
  self?: boolean;
  className?: string;
}) {
  if (name === null) {
    return (
      <span className={cn(unknownMentionChipClassName, className)}>
        @Unknown member
      </span>
    );
  }
  return (
    <span
      className={cn(
        self ? selfMentionChipClassName : mentionChipClassName,
        className
      )}
    >
      @{name}
    </span>
  );
}
