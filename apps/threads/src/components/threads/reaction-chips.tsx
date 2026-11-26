import { useState } from "react";

import { SmilePlusIcon } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@repo/ui/components/tooltip";
import { cn } from "@repo/ui/lib/utils";

import {
  REACTION_EMOJI,
  REACTION_LABELS,
  type ReactionEmoji,
} from "@/lib/reactions";
import type { ReactionSummary } from "@/lib/types";

function label(emoji: string): string {
  return REACTION_LABELS[emoji as ReactionEmoji] ?? emoji;
}

/** The fixed emoji set in a popover. */
export function ReactionPicker({
  onSelect,
  disabled,
  className,
}: {
  onSelect: (emoji: ReactionEmoji) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        aria-label="Add reaction"
        className={cn(
          "text-muted-foreground hover:border-border hover:text-foreground focus-visible:ring-ring bg-muted/60 inline-flex h-7 items-center rounded-lg border border-transparent px-2 transition-colors outline-none focus-visible:ring-2",
          className
        )}
      >
        <SmilePlusIcon className="size-4" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto flex-row gap-0.5 p-1">
        {REACTION_EMOJI.map((emoji) => (
          <button
            key={emoji}
            type="button"
            aria-label={label(emoji)}
            className="hover:bg-muted focus-visible:ring-ring grid size-8 place-items-center rounded-md text-lg leading-none outline-none focus-visible:ring-2"
            onClick={() => {
              setOpen(false);
              onSelect(emoji);
            }}
          >
            {emoji}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Reaction pills styled like Planeward's community chat
 * (`channels/reaction-chips.tsx`): the viewer's own in the accent colour.
 */
export function ReactionChips({
  reactions,
  canReact,
  disabled,
  onToggle,
}: {
  reactions: ReactionSummary[];
  canReact: boolean;
  disabled?: boolean;
  onToggle: (emoji: ReactionEmoji) => void;
}) {
  if (reactions.length === 0 && !canReact) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {reactions.map((reaction) => (
        <Tooltip key={reaction.emoji}>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-pressed={reaction.reactedByMe}
                aria-disabled={canReact ? undefined : true}
                aria-label={`${label(reaction.emoji)}, ${reaction.count} ${reaction.count === 1 ? "reaction" : "reactions"}`}
                className={cn(
                  "focus-visible:ring-ring inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 transition-colors outline-none focus-visible:ring-2 aria-disabled:cursor-default",
                  reaction.reactedByMe
                    ? "border-primary bg-primary/15 text-primary"
                    : "bg-muted/60 text-muted-foreground hover:border-border border-transparent"
                )}
                onClick={() => {
                  if (canReact && !disabled) {
                    onToggle(reaction.emoji as ReactionEmoji);
                  }
                }}
              >
                <span aria-hidden className="text-base leading-none">
                  {reaction.emoji}
                </span>
                <span
                  aria-hidden
                  className="text-xs font-semibold tabular-nums"
                >
                  {reaction.count}
                </span>
              </button>
            }
          />
          <TooltipContent>
            {reaction.count} {reaction.count === 1 ? "person" : "people"}{" "}
            reacted with {reaction.emoji}
          </TooltipContent>
        </Tooltip>
      ))}
      {canReact ? (
        <ReactionPicker onSelect={onToggle} disabled={disabled} />
      ) : null}
    </div>
  );
}
