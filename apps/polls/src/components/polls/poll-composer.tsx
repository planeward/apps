import { useId, useState, useTransition } from "react";

import { PlusIcon, XIcon } from "lucide-react";

import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";

import {
  MAX_OPTIONS,
  MIN_CLOSE_MS,
  MIN_OPTIONS,
  OPTION_MAX,
  QUESTION_MAX,
  type ResultsVisibility,
} from "@/lib/poll-constants";

/** What the composer sends; the server validates all of it again. */
export type PollDraft = {
  question: string;
  options: string[];
  multiple: boolean;
  maxChoices: number | null;
  anonymous: boolean;
  resultsVisibility: ResultsVisibility;
  closesAt: string | null;
};

const VISIBILITY: { value: ResultsVisibility; label: string; hint: string }[] =
  [
    {
      value: "always",
      label: "Always",
      hint: "Everyone sees results as votes come in.",
    },
    {
      value: "after_vote",
      label: "After voting",
      hint: "Members see results once they vote or the poll closes.",
    },
    {
      value: "after_close",
      label: "After closing",
      hint: "Results stay hidden until the poll closes.",
    },
  ];

/** `datetime-local` value for a Date, in the browser's time zone. */
function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The earliest closing time the picker offers. */
function minCloseInput(): string {
  return toLocalInput(new Date(Date.now() + MIN_CLOSE_MS + 60_000));
}

const selectClass =
  "border-input bg-background dark:bg-input/30 h-8 rounded-lg border px-2 text-sm";

type ChannelChoice = { id: string; name: string | null };

/**
 * New poll dialog, shared by the experience (the viewer's channel) and the
 * dashboard, which passes `channels` and requires one.
 */
export function PollComposer({
  open,
  onOpenChange,
  onSubmit,
  channels,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (draft: PollDraft & { channelId?: string }) => Promise<void>;
  channels?: ChannelChoice[];
}) {
  const id = useId();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [multiple, setMultiple] = useState(false);
  const [maxChoices, setMaxChoices] = useState<number | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [visibility, setVisibility] = useState<ResultsVisibility>("always");
  const [closesAt, setClosesAt] = useState("");
  const [channelId, setChannelId] = useState("");
  const [minClose, setMinClose] = useState(minCloseInput);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function reset() {
    setQuestion("");
    setOptions(["", ""]);
    setMultiple(false);
    setMaxChoices(null);
    setAnonymous(false);
    setVisibility("always");
    setClosesAt("");
    setChannelId("");
    setError(null);
  }

  const filled = options.map((option) => option.trim()).filter(Boolean);
  const effectiveMax =
    maxChoices !== null && maxChoices > filled.length ? null : maxChoices;

  function validate(): string | null {
    if (channels && !channelId) return "Pick a channel.";
    if (!question.trim()) return "Ask a question.";
    if (filled.length < MIN_OPTIONS) {
      return `Add at least ${MIN_OPTIONS} options.`;
    }
    const keys = new Set(filled.map((option) => option.toLocaleLowerCase()));
    if (keys.size !== filled.length) return "Options must be unique.";
    if (closesAt) {
      const at = new Date(closesAt).getTime();
      if (!Number.isFinite(at)) return "Pick a valid closing time.";
      if (at - Date.now() < MIN_CLOSE_MS) {
        return "Pick a closing time at least 5 minutes from now.";
      }
    }
    return null;
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        await onSubmit({
          question: question.trim(),
          options: filled,
          multiple,
          maxChoices: multiple ? effectiveMax : null,
          anonymous,
          resultsVisibility: visibility,
          closesAt: closesAt ? new Date(closesAt).toISOString() : null,
          ...(channels ? { channelId } : {}),
        });
        reset();
        onOpenChange(false);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      }
    });
  }

  const hint = VISIBILITY.find((entry) => entry.value === visibility)?.hint;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isPending) setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New poll</DialogTitle>
          <DialogDescription>
            Ask a question and give members something to pick.
          </DialogDescription>
        </DialogHeader>
        <form
          id={`${id}-form`}
          onSubmit={submit}
          className="flex flex-col gap-5"
        >
          {channels ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-channel`} required>
                Channel
              </Label>
              <select
                id={`${id}-channel`}
                className={selectClass}
                value={channelId}
                onChange={(event) => setChannelId(event.target.value)}
                required
              >
                <option value="" disabled>
                  Pick a Polls channel
                </option>
                {channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>
                    {channel.name ? `#${channel.name}` : channel.id}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-question`} required>
              Question
            </Label>
            <Input
              id={`${id}-question`}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={QUESTION_MAX}
              placeholder="What should we do next?"
              autoComplete="off"
              autoFocus
            />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium">Options</legend>
            {options.map((option, index) => (
              <div key={index} className="flex items-center gap-2">
                <Input
                  aria-label={`Option ${index + 1}`}
                  value={option}
                  onChange={(event) =>
                    setOptions((list) =>
                      list.map((value, i) =>
                        i === index ? event.target.value : value
                      )
                    )
                  }
                  maxLength={OPTION_MAX}
                  placeholder={`Option ${index + 1}`}
                  autoComplete="off"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove option ${index + 1}`}
                  disabled={options.length <= MIN_OPTIONS}
                  onClick={() =>
                    setOptions((list) => list.filter((_, i) => i !== index))
                  }
                >
                  <XIcon />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              disabled={options.length >= MAX_OPTIONS}
              onClick={() => setOptions((list) => [...list, ""])}
            >
              <PlusIcon />
              Add option
            </Button>
          </fieldset>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Label className="font-normal">
                <Checkbox
                  checked={multiple}
                  onCheckedChange={(checked) => {
                    setMultiple(checked);
                    if (!checked) setMaxChoices(null);
                  }}
                />
                Allow more than one pick
              </Label>
              {multiple ? (
                <div className="flex items-center gap-2 text-sm">
                  <label
                    htmlFor={`${id}-max`}
                    className="text-muted-foreground"
                  >
                    Max picks
                  </label>
                  <select
                    id={`${id}-max`}
                    className={selectClass}
                    value={effectiveMax ?? ""}
                    onChange={(event) =>
                      setMaxChoices(
                        event.target.value ? Number(event.target.value) : null
                      )
                    }
                  >
                    <option value="">No limit</option>
                    {Array.from(
                      { length: Math.max(0, filled.length - 1) },
                      (_, i) => i + 2
                    ).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
            <div className="flex flex-col gap-1">
              <Label className="font-normal">
                <Checkbox
                  checked={anonymous}
                  onCheckedChange={(checked) => setAnonymous(checked)}
                />
                Anonymous voting
              </Label>
              <p className="text-muted-foreground pl-6 text-xs">
                Nobody, staff included, can see who voted for what. This
                can&apos;t be changed later.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Show results</span>
            <Tabs
              value={visibility}
              onValueChange={(value) =>
                setVisibility(value as ResultsVisibility)
              }
            >
              <TabsList className="w-full">
                {VISIBILITY.map((entry) => (
                  <TabsTrigger key={entry.value} value={entry.value}>
                    {entry.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <p className="text-muted-foreground text-xs">{hint}</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-closes`} optional>
              Closes
            </Label>
            <Input
              id={`${id}-closes`}
              type="datetime-local"
              value={closesAt}
              min={minClose}
              onFocus={() => setMinClose(minCloseInput())}
              onChange={(event) => setClosesAt(event.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              Leave empty to keep the poll open until it&apos;s closed by hand.
            </p>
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
          <Button type="submit" form={`${id}-form`} isPending={isPending}>
            Create poll
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
