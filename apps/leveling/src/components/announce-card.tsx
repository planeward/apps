import { useEffect, useId, useRef, useState } from "react";

import { SendIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Label } from "@repo/ui/components/label";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Textarea } from "@repo/ui/components/textarea";

import {
  ANNOUNCE_PLACEHOLDERS,
  ANNOUNCE_TEMPLATE_MAX,
  announceSettingsSchema,
  MIN_ANNOUNCE_LEVEL,
  renderAnnouncement,
  type AnnounceErrorCode,
  type AnnounceSettings,
} from "@/lib/levels/announce";
import type { Ladder } from "@/lib/levels/ladder";
import {
  useDashboardAnnounce,
  useDashboardLadder,
  useSaveAnnounce,
  useTestAnnounce,
} from "@/lib/queries";
import type { AnnounceChannelJson, DashboardAnnounceJson } from "@/lib/types";

const SAMPLE_MEMBER = { id: "sample-member", name: "Alex Rivera" };

const selectClass =
  "border-input bg-background dark:bg-input/30 h-8 rounded-lg border px-2 text-sm disabled:opacity-50";

/** What went wrong, and what staff can do about it. */
export function announceErrorFix(
  code: AnnounceErrorCode | null,
  channel: string
): string {
  switch (code) {
    case "cannot_send":
      return `Let @everyone send messages in ${channel}: the app posts with @everyone's rights. Or pick another channel.`;
    case "channel_not_found":
      return `${channel} is gone or private. The channel must be public to @everyone (they can view it and send messages), or pick another channel.`;
    case "missing_scope":
      return "The app wasn't granted “Community — send messages” (COMMUNITY_MESSAGES_WRITE). Approve it on the workspace Apps page.";
    case "rejected":
      return "Planeward rejected the message. Check the template, then send a test message.";
    case null:
      return "Planeward couldn't take the message right now. Try again shortly.";
  }
}

function channelLabel(channels: AnnounceChannelJson[], id: string | null) {
  const channel = channels.find((item) => item.id === id);
  return channel ? `#${channel.name}` : "the chosen channel";
}

/** The preview's level: "from level", within the ladder. */
function sampleLevel(ladder: Ladder, minLevel: number) {
  return Math.max(1, Math.min(minLevel, ladder.length));
}

function AnnounceForm({
  data,
  ladder,
  canManage,
}: {
  data: DashboardAnnounceJson;
  ladder: Ladder;
  canManage: boolean;
}) {
  const id = useId();
  const save = useSaveAnnounce();
  const test = useTestAnnounce();
  const [draft, setDraft] = useState<AnnounceSettings>(data.settings);
  const [testError, setTestError] = useState<string | null>(null);
  const templateRef = useRef<HTMLTextAreaElement>(null);

  // Pick up the saved settings after a save or refetch.
  const serverKey = JSON.stringify(data.settings);
  useEffect(() => setDraft(data.settings), [serverKey]);

  const parsed = announceSettingsSchema.safeParse(draft);
  const dirty = JSON.stringify(draft) !== serverKey;
  const level = sampleLevel(ladder, draft.minLevel);
  const preview = renderAnnouncement({
    template: draft.template,
    ladder,
    level,
    member: { ...SAMPLE_MEMBER, xp: ladder[level - 1]?.minXp ?? 0 },
    mention: draft.mention,
  }).replaceAll(`@[${SAMPLE_MEMBER.id}]`, `@${SAMPLE_MEMBER.name}`);
  const ownMessage = Boolean(ladder[level - 1]?.announceMessage);
  const disabled = !canManage || save.isPending;
  const channels = data.channels;
  // A saved channel that's gone from the list stays selectable.
  const options =
    draft.channelId && !channels.some((c) => c.id === draft.channelId)
      ? [...channels, { id: draft.channelId, name: "(unavailable channel)" }]
      : channels;

  function insertPlaceholder(key: string) {
    const token = `{${key}}`;
    const element = templateRef.current;
    const start = element?.selectionStart ?? draft.template.length;
    const end = element?.selectionEnd ?? start;
    const template =
      draft.template.slice(0, start) + token + draft.template.slice(end);
    setDraft({ ...draft, template });
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed.success) return;
    save.mutate(parsed.data, {
      onSuccess: () => toast.success("Level-up messages saved"),
      onError: (error) => toast.error(error.message),
    });
  }

  function sendTest() {
    if (!draft.channelId) return;
    setTestError(null);
    test.mutate(
      { channelId: draft.channelId, template: draft.template, level },
      {
        onSuccess: (result) => {
          const where = channelLabel(channels, draft.channelId);
          if (result.posted) {
            toast.success(`Test message posted in ${where}`);
          } else {
            setTestError(
              `${result.error} ${announceErrorFix(result.code, where)}`
            );
          }
        },
        onError: (error) => setTestError(error.message),
      }
    );
  }

  const firstIssue = parsed.success ? null : parsed.error.issues[0];

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {data.lastError ? (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/5 flex flex-col gap-1 rounded-lg border p-3 text-sm"
        >
          <span className="text-destructive font-medium">
            The last level-up message wasn&apos;t posted (
            {new Date(data.lastError.at).toLocaleString()}).
          </span>
          <span>
            {announceErrorFix(
              data.lastError.code,
              channelLabel(channels, data.settings.channelId)
            )}
          </span>
        </div>
      ) : null}

      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-enabled`}
          checked={draft.enabled}
          disabled={disabled}
          onCheckedChange={(checked) =>
            setDraft({ ...draft, enabled: checked === true })
          }
        />
        <Label htmlFor={`${id}-enabled`}>Post level-ups in a channel</Label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-channel`}>Channel</Label>
          <select
            id={`${id}-channel`}
            className={selectClass}
            value={draft.channelId ?? ""}
            disabled={disabled}
            onChange={(event) =>
              setDraft({ ...draft, channelId: event.target.value || null })
            }
          >
            <option value="">
              {channels.length === 0
                ? "No text channels available"
                : "Pick a text channel"}
            </option>
            {options.map((channel) => (
              <option key={channel.id} value={channel.id}>
                #{channel.name}
              </option>
            ))}
          </select>
          <span className="text-muted-foreground text-xs">
            {data.listError
              ? `Couldn't list channels: ${data.listError}`
              : "@everyone must be able to send messages there."}
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-min`}>From level</Label>
          <select
            id={`${id}-min`}
            className={selectClass}
            value={draft.minLevel}
            disabled={disabled}
            onChange={(event) =>
              setDraft({ ...draft, minLevel: Number(event.target.value) })
            }
          >
            {ladder.slice(MIN_ANNOUNCE_LEVEL - 1).map((rung, index) => (
              <option key={rung.name} value={index + MIN_ANNOUNCE_LEVEL}>
                Level {index + MIN_ANNOUNCE_LEVEL}: {rung.name}
              </option>
            ))}
            {draft.minLevel > ladder.length ? (
              <option value={draft.minLevel}>Level {draft.minLevel}</option>
            ) : null}
          </select>
          <span className="text-muted-foreground text-xs">
            Lower levels level up quietly.
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-template`}>Message</Label>
        <Textarea
          ref={templateRef}
          id={`${id}-template`}
          rows={2}
          maxLength={ANNOUNCE_TEMPLATE_MAX}
          value={draft.template}
          disabled={disabled}
          onChange={(event) =>
            setDraft({ ...draft, template: event.target.value })
          }
        />
        <div className="flex flex-wrap gap-1.5">
          {ANNOUNCE_PLACEHOLDERS.map((placeholder) => (
            <Button
              key={placeholder.key}
              type="button"
              variant="outline"
              size="xs"
              title={placeholder.label}
              disabled={disabled}
              onClick={() => insertPlaceholder(placeholder.key)}
            >
              <code>{`{${placeholder.key}}`}</code>
            </Button>
          ))}
        </div>
        <span className="text-muted-foreground text-xs">
          A level&apos;s own message in the ladder replaces this one. @everyone
          and @here are removed.
        </span>
      </div>

      <div className="flex items-start gap-2">
        <Checkbox
          id={`${id}-mention`}
          checked={draft.mention}
          disabled={disabled}
          onCheckedChange={(checked) =>
            setDraft({ ...draft, mention: checked === true })
          }
        />
        <div className="flex flex-col gap-0.5">
          <Label htmlFor={`${id}-mention`}>Mention the member</Label>
          <span className="text-muted-foreground text-xs">
            <code>{"{member}"}</code> notifies them, which counts toward the
            app&apos;s hourly notification limit. Off, it&apos;s their name.
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">
          Preview: {SAMPLE_MEMBER.name} reaches level {level}
        </span>
        <pre className="bg-muted/50 max-h-40 overflow-auto rounded-lg border p-3 font-sans text-sm whitespace-pre-wrap">
          {preview || " "}
        </pre>
        {ownMessage ? (
          <span className="text-muted-foreground text-xs">
            Level {level} has its own message in the ladder.
          </span>
        ) : null}
      </div>

      {firstIssue && canManage ? (
        <p role="alert" className="text-destructive text-sm">
          {firstIssue.message}
        </p>
      ) : null}
      {testError ? (
        <p role="alert" className="text-destructive text-sm">
          Test message not posted: {testError}
        </p>
      ) : null}

      {canManage ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!draft.channelId || !preview || test.isPending}
            isPending={test.isPending}
            onClick={sendTest}
          >
            <SendIcon /> Send test message
          </Button>
          <Button
            type="submit"
            disabled={!dirty || !parsed.success}
            isPending={save.isPending}
          >
            Save
          </Button>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          You need the <strong>Manage levels</strong> permission to change
          level-up messages.
        </p>
      )}
    </form>
  );
}

/**
 * "Level-up messages": post a message in a chat channel when a member
 * reaches a new level (`levels.manage` to change; the server re-checks).
 */
export function AnnounceCard({ canManage }: { canManage: boolean }) {
  const announce = useDashboardAnnounce();
  const ladder = useDashboardLadder();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Level-up messages</CardTitle>
        <CardDescription>
          Celebrate in chat: the app posts once when a member reaches a new
          level. Dropping a level, coming back after a lapse and ladder re-syncs
          stay quiet.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {announce.isPending || ladder.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : announce.isError || ladder.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {(announce.error ?? ladder.error)?.message}
          </p>
        ) : (
          <AnnounceForm
            data={announce.data}
            ladder={ladder.data.ladder}
            canManage={canManage}
          />
        )}
      </CardContent>
    </Card>
  );
}
