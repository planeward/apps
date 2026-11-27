import { useId, useState, useTransition } from "react";

import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";

import { announcementBody } from "@/lib/announce";
import { INTRO_MAX } from "@/lib/poll-constants";
import { useApi } from "@/lib/queries";
import type { AnnounceTargetJson, DashboardPollJson } from "@/lib/types";

/**
 * "Announce this poll": post it to a text channel as the app. The preview is
 * built with the same function the server uses.
 */
export function AnnounceDialog({
  poll,
  targets,
  listError,
  open,
  onOpenChange,
}: {
  poll: DashboardPollJson;
  targets: AnnounceTargetJson[];
  listError: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const api = useApi();
  const [channelId, setChannelId] = useState("");
  const [intro, setIntro] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const preview = announcementBody(
    {
      question: poll.question,
      options: poll.options.map((option) => option.label),
      multiple: poll.multiple,
      maxChoices: poll.maxChoices,
      closesAt: poll.closesAt ? new Date(poll.closesAt) : null,
      channelName: poll.channelName,
    },
    { intro }
  );

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!channelId) {
      setError("Pick a channel.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await api(`/api/dashboard/polls/${poll.id}/announce`, {
          method: "POST",
          body: { channelId, intro: intro.trim() || undefined },
        });
        const target = targets.find((t) => t.id === channelId);
        toast.success(`Announced in #${target?.name ?? "channel"}`);
        setIntro("");
        onOpenChange(false);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Announce poll</DialogTitle>
          <DialogDescription>
            Posts this poll to a text channel as the app, with the channel where
            members vote.
          </DialogDescription>
        </DialogHeader>
        <form
          id={`${id}-form`}
          onSubmit={submit}
          className="flex flex-col gap-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-channel`} required>
              Post to
            </Label>
            <select
              id={`${id}-channel`}
              className="border-input bg-background dark:bg-input/30 h-8 rounded-lg border px-2 text-sm"
              value={channelId}
              onChange={(event) => setChannelId(event.target.value)}
            >
              <option value="" disabled>
                {targets.length === 0
                  ? "No text channels available"
                  : "Pick a text channel"}
              </option>
              {targets.map((target) => (
                <option key={target.id} value={target.id}>
                  #{target.name}
                </option>
              ))}
            </select>
            {listError ? (
              <p className="text-muted-foreground text-xs">
                Couldn&apos;t list channels: {listError}
              </p>
            ) : (
              <p className="text-muted-foreground text-xs">
                Only channels where @everyone can post accept the app&apos;s
                messages.
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-intro`} optional>
              Intro
            </Label>
            <Textarea
              id={`${id}-intro`}
              value={intro}
              onChange={(event) => setIntro(event.target.value)}
              maxLength={INTRO_MAX}
              rows={2}
              placeholder="We'd love your input on this one."
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Preview</span>
            <pre className="bg-muted/50 max-h-56 overflow-auto rounded-lg border p-3 font-sans text-sm whitespace-pre-wrap">
              {preview}
            </pre>
          </div>
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={`${id}-form`}
            isPending={isPending}
            disabled={!channelId}
          >
            Post announcement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
