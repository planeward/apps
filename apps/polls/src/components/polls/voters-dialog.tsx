import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Skeleton } from "@repo/ui/components/skeleton";

import { communityInitials } from "@/lib/identity";
import { useVoters } from "@/lib/queries";

/** Who voted for each option. The server only answers for public polls. */
export function VotersDialog({
  pollId,
  question,
  open,
  onOpenChange,
}: {
  pollId: string;
  question: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const query = useVoters(pollId, open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Voters</DialogTitle>
          <DialogDescription className="line-clamp-2">
            {question}
          </DialogDescription>
        </DialogHeader>
        {query.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : query.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {query.error.message}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {query.data.map((option) => (
              <section key={option.optionId} className="flex flex-col gap-2">
                <h3 className="flex items-baseline justify-between gap-2 text-sm font-medium">
                  <span className="break-words">{option.label}</span>
                  <span className="text-muted-foreground shrink-0 tabular-nums">
                    {option.count}
                  </span>
                </h3>
                {option.voters.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No votes yet.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {option.voters.map((voter, index) => (
                      <li
                        key={`${voter.name}-${index}`}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Avatar size="sm">
                          <AvatarFallback>
                            {communityInitials(voter.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate">{voter.name}</span>
                      </li>
                    ))}
                    {option.count > option.voters.length ? (
                      <li className="text-muted-foreground text-xs">
                        and {option.count - option.voters.length} more
                      </li>
                    ) : null}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
