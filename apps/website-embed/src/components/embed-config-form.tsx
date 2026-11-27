import { useId, useState } from "react";

import { InfoIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { Textarea } from "@repo/ui/components/textarea";

import {
  DEFAULT_LOW_POOL_THRESHOLD,
  DESCRIPTION_MAX,
  embedConfigSchema,
  TITLE_MAX,
} from "@/lib/embed-config";
import { knownLaunchOnly, parseEmbedUrl } from "@/lib/embed-url";
import type { FramabilityResult } from "@/lib/framability";
import { useCheckUrl, useSaveConfig, type ConfigTarget } from "@/lib/queries";
import type { EmbedConfigJson } from "@/lib/types";

import { EmbedFrame } from "./embed-frame";
import { FramabilityVerdictView } from "./framability-verdict";

/**
 * A channel's site settings, used in place (experience, admins with
 * `embed.configure`) and on the dashboard (`embeds.manage`). The server
 * validates and checks the URL again on save.
 */
export function EmbedConfigForm({
  target,
  initial,
  onDone,
}: {
  target: ConfigTarget;
  initial: EmbedConfigJson | null;
  onDone?: () => void;
}) {
  const id = useId();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [mode, setMode] = useState<"embed" | "launch">(
    initial?.mode ?? "embed"
  );
  const [codesEnabled, setCodesEnabled] = useState(
    initial?.codesEnabled ?? false
  );
  const [threshold, setThreshold] = useState(
    String(initial?.lowPoolThreshold ?? DEFAULT_LOW_POOL_THRESHOLD)
  );
  const [check, setCheck] = useState<{
    url: string;
    result: FramabilityResult;
  } | null>(
    initial?.framability
      ? { url: initial.url, result: initial.framability }
      : null
  );
  const [error, setError] = useState<string | null>(null);

  const checkUrl = useCheckUrl(target);
  const save = useSaveConfig(target);

  const parsedUrl = url.trim()
    ? parseEmbedUrl(url, {
        appOrigin:
          typeof window === "undefined" ? undefined : window.location.origin,
      })
    : null;
  const urlError = parsedUrl && !parsedUrl.ok ? parsedUrl.error : null;
  const launchOnly = Boolean(
    parsedUrl?.ok && knownLaunchOnly(parsedUrl.url.hostname)
  );
  const currentCheck = check && check.url === url.trim() ? check.result : null;
  const previewUrl = parsedUrl?.ok && !launchOnly ? parsedUrl.url.href : null;

  function runCheck() {
    setError(null);
    checkUrl.mutate(url.trim(), {
      onSuccess: (result) => setCheck({ url: url.trim(), result }),
      onError: (cause) => setError(cause.message),
    });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = embedConfigSchema.safeParse({
      title,
      description,
      url,
      mode,
      codesEnabled,
      lowPoolThreshold: Number(threshold),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    setError(null);
    save.mutate(parsed.data, {
      onSuccess: (saved) => {
        if (saved.framability) {
          setCheck({ url: saved.url, result: saved.framability });
        }
        toast.success("Site saved");
        onDone?.();
      },
      onError: (cause) => setError(cause.message),
    });
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={submit} noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-url`}>Site URL</Label>
        <div className="flex gap-2">
          <Input
            id={`${id}-url`}
            type="url"
            inputMode="url"
            placeholder="https://example.com/tool"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            aria-invalid={urlError ? true : undefined}
            aria-describedby={`${id}-url-help`}
            className="font-mono text-sm"
          />
          <Button
            type="button"
            variant="outline"
            onClick={runCheck}
            isPending={checkUrl.isPending}
            disabled={!parsedUrl?.ok}
          >
            Check
          </Button>
        </div>
        <p id={`${id}-url-help`} className="text-muted-foreground text-sm">
          {urlError ??
            "Check tests from the server whether the site allows being shown in a frame."}
        </p>
        {launchOnly ? (
          <div
            role="status"
            className="flex flex-wrap items-center gap-2 rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-800 dark:border-yellow-600 dark:bg-yellow-400/5 dark:text-yellow-300"
          >
            <span>
              claude.ai only lets its own pages frame it, so it opens as a
              Launch card.
            </span>
            {mode === "embed" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMode("launch")}
              >
                Use Launch card
              </Button>
            ) : null}
          </div>
        ) : null}
        {currentCheck && !launchOnly ? (
          <FramabilityVerdictView
            result={currentCheck}
            mode={mode}
            onUseLaunch={() => setMode("launch")}
          />
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-title`}>Title</Label>
        <Input
          id={`${id}-title`}
          value={title}
          maxLength={TITLE_MAX}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="AI Script Room"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-description`}>Description</Label>
        <Textarea
          id={`${id}-description`}
          value={description}
          maxLength={DESCRIPTION_MAX}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="What members can do with this tool."
          rows={2}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label>How members see it</Label>
        <Tabs
          value={mode}
          onValueChange={(value) => setMode(value as "embed" | "launch")}
        >
          <TabsList>
            <TabsTrigger value="embed" disabled={launchOnly}>
              Embed
            </TabsTrigger>
            <TabsTrigger value="launch">Launch card</TabsTrigger>
          </TabsList>
        </Tabs>
        <p className="text-muted-foreground text-sm">
          {mode === "embed"
            ? "The site shows inside the channel, with an Open in new tab link."
            : "A card with the title, description, the member's code and an Open button that opens the site in a new tab."}
        </p>
        {mode === "embed" ? (
          <p className="text-muted-foreground flex items-start gap-2 text-sm">
            <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            Sites that need a login often fail inside a frame within another
            site, because browsers block their cookies there. Use a Launch card
            for those.
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${id}-codes`}
            checked={codesEnabled}
            onCheckedChange={(checked) => setCodesEnabled(checked === true)}
          />
          <Label htmlFor={`${id}-codes`}>Hand out access codes</Label>
        </div>
        {codesEnabled ? (
          <div className="flex flex-col gap-1.5 pl-6">
            <Label htmlFor={`${id}-threshold`}>Low pool warning</Label>
            <Input
              id={`${id}-threshold`}
              type="number"
              min={0}
              step={1}
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
              className="w-28"
            />
            <p className="text-muted-foreground text-sm">
              Warn staff when this many unclaimed codes or fewer are left. Each
              member claims one code from the pool; this app doesn’t check
              codes, the tool does.
            </p>
          </div>
        ) : null}
      </div>

      {mode === "embed" && previewUrl ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">Preview</p>
          <EmbedFrame url={previewUrl} title="Preview" className="h-80" />
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" isPending={save.isPending}>
          Save
        </Button>
        {onDone ? (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
