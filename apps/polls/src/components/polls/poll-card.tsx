import { useId, useState } from "react";

import {
  EllipsisIcon,
  EyeOffIcon,
  LockIcon,
  LockOpenIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";

import { usePollMutation } from "@/lib/queries";
import { formatDateTime, formatRelativeTime } from "@/lib/time";
import type { PollJson } from "@/lib/types";

import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { hiddenResultsText, PollResults } from "./poll-results";
import { VotersDialog } from "./voters-dialog";

const onError = (error: Error) => toast.error(error.message);

/** "Pick one", "Pick up to 3", "Pick any". */
export function pickRule(poll: Pick<PollJson, "multiple" | "maxChoices">) {
  if (!poll.multiple) return "Pick one";
  return poll.maxChoices ? `Pick up to ${poll.maxChoices}` : "Pick any";
}

/** "Closes in 3 hours", "Closed 2 days ago", or null. */
export function timingText(poll: PollJson): string | null {
  if (poll.state === "closed") {
    const at = poll.closedAt ?? poll.closesAt;
    return at ? `Closed ${formatRelativeTime(at)}` : "Closed";
  }
  return poll.closesAt ? `Closes ${formatRelativeTime(poll.closesAt)}` : null;
}

function ManageMenu({ poll }: { poll: PollJson }) {
  const [confirming, setConfirming] = useState(false);
  const patch = usePollMutation(
    (api, body: { closed?: boolean; pinned?: boolean }) =>
      api(`/api/polls/${poll.id}`, { method: "PATCH", body })
  );
  const remove = usePollMutation((api) =>
    api(`/api/polls/${poll.id}`, { method: "DELETE" })
  );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-sm" aria-label="Poll actions">
              <EllipsisIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuGroup>
            {poll.canPin ? (
              <DropdownMenuItem
                onClick={() =>
                  patch.mutate({ pinned: !poll.pinnedAt }, { onError })
                }
              >
                {poll.pinnedAt ? <PinOffIcon /> : <PinIcon />}
                {poll.pinnedAt ? "Unpin" : "Pin to top"}
              </DropdownMenuItem>
            ) : null}
            {poll.canManage ? (
              <DropdownMenuItem
                onClick={() =>
                  patch.mutate(
                    { closed: poll.state === "open" },
                    {
                      onError,
                      onSuccess: () =>
                        toast.success(
                          poll.state === "open"
                            ? "Poll closed"
                            : "Poll reopened"
                        ),
                    }
                  )
                }
              >
                {poll.state === "open" ? <LockIcon /> : <LockOpenIcon />}
                {poll.state === "open" ? "Close poll" : "Reopen poll"}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuGroup>
          {poll.canManage ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setConfirming(true)}
                >
                  <Trash2Icon />
                  Delete poll
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDeleteDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete poll?"
        description={`“${poll.question}” and all of its votes will be deleted for everyone. This can't be undone.`}
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
        }}
      />
    </>
  );
}

function VoteForm({
  poll,
  onDone,
  onCancel,
}: {
  poll: PollJson;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const [picked, setPicked] = useState<string[]>(poll.myOptionIds);
  const vote = usePollMutation((api, optionIds: string[]) =>
    api(`/api/polls/${poll.id}/vote`, { method: "PUT", body: { optionIds } })
  );
  const limit = poll.multiple ? (poll.maxChoices ?? poll.options.length) : 1;

  function toggle(optionId: string, on: boolean) {
    setPicked((current) => {
      if (!poll.multiple) return on ? [optionId] : [];
      if (!on) return current.filter((value) => value !== optionId);
      return current.length >= limit ? current : [...current, optionId];
    });
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        vote.mutate(picked, { onError, onSuccess: onDone });
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{poll.question}</legend>
        {poll.options.map((option) => {
          const checked = picked.includes(option.id);
          const optionId = `${id}-${option.id}`;
          const disabled = poll.multiple && !checked && picked.length >= limit;
          return (
            <label
              key={option.id}
              htmlFor={optionId}
              className={cn(
                "hover:bg-muted/60 flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors",
                checked && "border-primary bg-primary/5",
                disabled && "cursor-not-allowed opacity-60"
              )}
            >
              {poll.multiple ? (
                <Checkbox
                  id={optionId}
                  checked={checked}
                  disabled={disabled}
                  onCheckedChange={(on) => toggle(option.id, on)}
                />
              ) : (
                <input
                  id={optionId}
                  type="radio"
                  name={`${id}-choice`}
                  className="accent-primary size-4"
                  checked={checked}
                  onChange={(event) => toggle(option.id, event.target.checked)}
                />
              )}
              <span className="break-words">{option.label}</span>
            </label>
          );
        })}
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="submit"
          size="sm"
          isPending={vote.isPending}
          disabled={picked.length === 0}
        >
          {poll.myOptionIds.length > 0 ? "Update vote" : "Vote"}
        </Button>
        {onCancel ? (
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <span className="text-muted-foreground text-xs">{pickRule(poll)}</span>
      </div>
    </form>
  );
}

/** One poll in the channel: vote, see results, manage. */
export function PollCard({ poll }: { poll: PollJson }) {
  const [editing, setEditing] = useState(false);
  const [showVoters, setShowVoters] = useState(false);
  const retract = usePollMutation((api) =>
    api(`/api/polls/${poll.id}/vote`, { method: "DELETE" })
  );
  const hasVoted = poll.myOptionIds.length > 0;
  const voting = poll.canVote && (!hasVoted || editing);
  const timing = timingText(poll);
  const myLabels = poll.options
    .filter((option) => poll.myOptionIds.includes(option.id))
    .map((option) => option.label);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base leading-snug break-words">
          {poll.question}
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-1.5">
          <span>
            {poll.creatorName} ·{" "}
            <time
              dateTime={poll.createdAt}
              title={formatDateTime(poll.createdAt)}
            >
              {formatRelativeTime(poll.createdAt)}
            </time>
          </span>
          {poll.pinnedAt ? (
            <Badge variant="secondary">
              <PinIcon />
              Pinned
            </Badge>
          ) : null}
          {poll.state === "closed" ? (
            <Badge variant="outline">
              <LockIcon />
              Closed
            </Badge>
          ) : null}
          {poll.multiple ? (
            <Badge variant="outline">{pickRule(poll)}</Badge>
          ) : null}
          {poll.anonymous ? (
            <Badge variant="outline">
              <EyeOffIcon />
              Anonymous
            </Badge>
          ) : null}
        </CardDescription>
        {poll.canManage || poll.canPin ? (
          <CardAction>
            <ManageMenu poll={poll} />
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {voting ? (
          <VoteForm
            key={poll.myOptionIds.join(",")}
            poll={poll}
            onDone={() => setEditing(false)}
            onCancel={hasVoted ? () => setEditing(false) : undefined}
          />
        ) : poll.resultsVisible ? (
          <PollResults poll={poll} />
        ) : hasVoted ? (
          <p className="text-sm">
            You voted for{" "}
            <span className="font-medium">{myLabels.join(", ")}</span>.
          </p>
        ) : null}

        {!poll.resultsVisible ? (
          <p className="text-muted-foreground text-sm">
            {hiddenResultsText(poll)}
          </p>
        ) : null}

        {!voting && hasVoted && poll.canVote ? (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing(true)}
            >
              Change vote
            </Button>
            <Button
              size="sm"
              variant="ghost"
              isPending={retract.isPending}
              onClick={() =>
                retract.mutate(undefined, {
                  onError,
                  onSuccess: () => toast.success("Vote removed"),
                })
              }
            >
              Remove vote
            </Button>
          </div>
        ) : null}
        {!poll.canVote && poll.state === "open" && !hasVoted ? (
          <p className="text-muted-foreground text-sm">
            You can&apos;t vote in this channel.
          </p>
        ) : null}
      </CardContent>
      <CardFooter className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
        <span>
          {poll.voterCount !== null
            ? `${poll.voterCount} ${poll.voterCount === 1 ? "voter" : "voters"}`
            : "Votes hidden"}
          {timing ? (
            <>
              {" · "}
              <span
                title={
                  poll.closedAt || poll.closesAt
                    ? formatDateTime((poll.closedAt ?? poll.closesAt)!)
                    : undefined
                }
              >
                {timing}
              </span>
            </>
          ) : null}
        </span>
        {poll.votersVisible && (poll.voterCount ?? 0) > 0 ? (
          <Button size="xs" variant="ghost" onClick={() => setShowVoters(true)}>
            <UsersIcon />
            See voters
          </Button>
        ) : null}
      </CardFooter>
      {poll.votersVisible ? (
        <VotersDialog
          pollId={poll.id}
          question={poll.question}
          open={showVoters}
          onOpenChange={setShowVoters}
        />
      ) : null}
    </Card>
  );
}
