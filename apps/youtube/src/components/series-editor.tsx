import { useId, useState, useTransition } from "react";

import { ListVideoIcon, RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Textarea } from "@repo/ui/components/textarea";

import type { EditorData } from "@/lib/types";
import { useViewerJson, useViewerSend } from "@/lib/use-viewer-json";
import { playlistUrl } from "@/lib/youtube-url";

import { SeriesListEditor } from "./series-list-editor";

type EditorResponse = { data: EditorData; result?: Record<string, unknown> };

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The series editor, shared by the dashboard (`basePath` =
 * `/api/dashboard/channels/<id>/series`) and in-place editing in the channel
 * (`/api/series`). Every write returns the fresh editor data.
 */
export function SeriesEditor({
  basePath,
  readOnly = false,
  onChange,
}: {
  basePath: string;
  readOnly?: boolean;
  /** Called after each successful write. */
  onChange?: () => void;
}) {
  const result = useViewerJson<EditorResponse>(basePath);
  const send = useViewerSend();

  if (result.status === "loading") {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (result.status === "error") {
    return (
      <p role="alert" className="text-destructive text-sm">
        {result.error}
      </p>
    );
  }

  const data = result.data.data;
  const write = async (
    method: string,
    path: string,
    body?: unknown
  ): Promise<EditorResponse> => {
    const response = await send<EditorResponse>(
      method,
      `${basePath}${path}`,
      body
    );
    result.setData(response);
    onChange?.();
    return response;
  };

  return (
    <div className="flex flex-col gap-4">
      {readOnly ? (
        <p className="text-muted-foreground text-sm">
          You can view this series. Editing needs the <code>videos.manage</code>{" "}
          permission.
        </p>
      ) : (
        <>
          <SettingsCard data={data} write={write} />
          <div className="grid gap-4 lg:grid-cols-2">
            <AddVideosCard write={write} />
            <PlaylistCard data={data} write={write} />
          </div>
        </>
      )}
      <SeriesListEditor data={data} readOnly={readOnly} write={write} />
    </div>
  );
}

type Write = (
  method: string,
  path: string,
  body?: unknown
) => Promise<EditorResponse>;

function SettingsCard({ data, write }: { data: EditorData; write: Write }) {
  const id = useId();
  const [title, setTitle] = useState(data.series.title);
  const [description, setDescription] = useState(data.series.description);
  const [sequential, setSequential] = useState(data.series.sequential);
  const [completionBadge, setCompletionBadge] = useState(
    data.series.completionBadge
  );
  const [isPending, startTransition] = useTransition();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Series</CardTitle>
        <CardDescription>
          Members see the title and description above the player.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            startTransition(async () => {
              try {
                await write("PUT", "", {
                  title,
                  description,
                  sequential,
                  completionBadge,
                });
                toast.success("Series saved");
              } catch (error) {
                toast.error(message(error));
              }
            });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-title`}>Title</Label>
            <Input
              id={`${id}-title`}
              value={title}
              maxLength={120}
              required
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-description`} optional>
              Description
            </Label>
            <Textarea
              id={`${id}-description`}
              value={description}
              maxLength={1000}
              rows={3}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox
              checked={sequential}
              onCheckedChange={(checked) => setSequential(checked === true)}
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">Unlock in order</span>
              <span className="text-muted-foreground">
                Each video opens once the one before it is watched.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox
              checked={completionBadge}
              onCheckedChange={(checked) =>
                setCompletionBadge(checked === true)
              }
            />
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">Completion badge</span>
              <span className="text-muted-foreground">
                Members who watch every video get a badge and a notification.
              </span>
            </span>
          </label>
          <div>
            <Button type="submit" isPending={isPending}>
              Save
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function AddVideosCard({ write }: { write: Write }) {
  const id = useId();
  const [urls, setUrls] = useState("");
  const [isPending, startTransition] = useTransition();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add videos</CardTitle>
        <CardDescription>
          Paste YouTube links, one per line. Titles and thumbnails come from
          YouTube. New videos go at the end.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            startTransition(async () => {
              try {
                const response = await write("POST", "/videos", { urls });
                const outcome = response.result as {
                  added: number;
                  alreadyInSeries: string[];
                  notFound: string[];
                  invalid: string[];
                };
                const notes = [
                  outcome.alreadyInSeries.length > 0
                    ? `${outcome.alreadyInSeries.length} already in the series`
                    : null,
                  outcome.notFound.length > 0
                    ? `${outcome.notFound.length} not found on YouTube`
                    : null,
                  outcome.invalid.length > 0
                    ? `${outcome.invalid.length} not a video link`
                    : null,
                ].filter(Boolean);
                toast.success(
                  `Added ${outcome.added} video${outcome.added === 1 ? "" : "s"}${
                    notes.length > 0 ? ` (${notes.join(", ")})` : ""
                  }`
                );
                setUrls("");
              } catch (error) {
                toast.error(message(error));
              }
            });
          }}
        >
          <Label htmlFor={id} className="sr-only">
            Video links
          </Label>
          <Textarea
            id={id}
            value={urls}
            rows={4}
            placeholder={
              "https://youtu.be/…\nhttps://www.youtube.com/watch?v=…"
            }
            onChange={(event) => setUrls(event.target.value)}
          />
          <div>
            <Button type="submit" isPending={isPending} disabled={!urls.trim()}>
              Add videos
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function PlaylistCard({ data, write }: { data: EditorData; write: Write }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [isImporting, startImport] = useTransition();
  const [isSyncing, startSync] = useTransition();
  const { playlistId, syncedAt } = data.series;
  const available = data.importAvailable;

  const report = (response: EditorResponse) => {
    const outcome = response.result as {
      added: number;
      flagged: number;
      restored: number;
    };
    toast.success(
      `Added ${outcome.added}, flagged ${outcome.flagged} as removed, restored ${outcome.restored}.`
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListVideoIcon className="size-4" aria-hidden />
          Playlist
        </CardTitle>
        <CardDescription>
          Import a public or unlisted playlist. Sync adds new videos at the end
          and flags removed ones; nobody’s progress is deleted.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!available ? (
          <p role="note" className="bg-muted rounded-lg p-3 text-sm">
            Playlist import and sync need a YouTube Data API key. Add{" "}
            <code>YOUTUBE_API_KEY</code> as a Worker secret (or in{" "}
            <code>.env</code> locally). Pasted video links work without it.
          </p>
        ) : null}
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            startImport(async () => {
              try {
                report(await write("POST", "/import", { url }));
                setUrl("");
              } catch (error) {
                toast.error(message(error));
              }
            });
          }}
        >
          <Label htmlFor={id} className="sr-only">
            Playlist link
          </Label>
          <Input
            id={id}
            value={url}
            placeholder="https://www.youtube.com/playlist?list=PL…"
            disabled={!available}
            onChange={(event) => setUrl(event.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            isPending={isImporting}
            disabled={!available || !url.trim()}
          >
            Import
          </Button>
        </form>
        {playlistId ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">
              From{" "}
              <a
                href={playlistUrl(playlistId)}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4"
              >
                this playlist
              </a>
              {syncedAt
                ? `, synced ${new Date(syncedAt).toLocaleString()}`
                : null}
            </span>
            <Button
              variant="outline"
              size="sm"
              isPending={isSyncing}
              disabled={!available}
              onClick={() =>
                startSync(async () => {
                  try {
                    report(await write("POST", "/sync"));
                  } catch (error) {
                    toast.error(message(error));
                  }
                })
              }
            >
              <RefreshCwIcon aria-hidden />
              Sync from YouTube
            </Button>
          </div>
        ) : (
          <Badge variant="outline" className="w-fit">
            Manual list
          </Badge>
        )}
      </CardContent>
    </Card>
  );
}
