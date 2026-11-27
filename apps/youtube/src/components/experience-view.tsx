import { useCallback, useMemo, useState } from "react";

import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ListIcon,
  LockIcon,
  PartyPopperIcon,
  PencilIcon,
  TvMinimalPlayIcon,
} from "lucide-react";
import { toast } from "sonner";

import { can } from "@repo/planeward/client";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";

import { playbackOrder } from "@/lib/ordering";
import {
  isUnlocked,
  resumePosition,
  seriesProgress,
  startingVideo,
} from "@/lib/progress";
import type { ExperienceData, ProgressJson, ProgressResult } from "@/lib/types";
import { useViewerClaims } from "@/lib/use-viewer-claims";
import { useViewerJson, useViewerSend } from "@/lib/use-viewer-json";

import { FrameGate } from "./frame-gate";
import { SeriesEditor } from "./series-editor";
import { SeriesProgressBar, VideoList } from "./video-list";
import { YouTubePlayer, type PlayerReport } from "./youtube-player";

function SeriesPlayer({
  data,
  canTrack,
  canEdit,
  onEdit,
  celebrateOnOpen,
}: {
  data: ExperienceData;
  canTrack: boolean;
  canEdit: boolean;
  onEdit: () => void;
  celebrateOnOpen: boolean;
}) {
  const send = useViewerSend();
  const [progress, setProgress] = useState(
    () => new Map(data.progress.map((row) => [row.videoId, row]))
  );
  // The notification deep link only celebrates a series the viewer finished.
  const [celebrate, setCelebrate] = useState(
    celebrateOnOpen && data.completedAt !== null
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Members never see videos flagged as removed from the playlist.
  const videos = useMemo(
    () => data.videos.filter((video) => !video.removedFromPlaylistAt),
    [data.videos]
  );
  const ordered = useMemo(
    () => playbackOrder(data.sections, videos),
    [data.sections, videos]
  );
  const order = useMemo(() => ordered.map((video) => video.id), [ordered]);
  const watched = useMemo(
    () =>
      new Set(
        [...progress.values()]
          .filter((row) => row.watchedAt)
          .map((row) => row.videoId)
      ),
    [progress]
  );
  const { sequential } = data.series;
  const isLocked = useCallback(
    (id: string) => !isUnlocked(order, watched, id, sequential),
    [order, watched, sequential]
  );

  const [selectedId, setSelectedId] = useState<string | null>(() =>
    startingVideo(order, watched, sequential)
  );
  const index = selectedId ? order.indexOf(selectedId) : -1;
  const selected = index === -1 ? ordered[0] : ordered[index];
  const position = selected ? order.indexOf(selected.id) : -1;
  const previous = position > 0 ? ordered[position - 1] : undefined;
  const next = position >= 0 ? ordered[position + 1] : undefined;
  const counts = seriesProgress(
    videos.map((video) => ({ id: video.id, removed: false })),
    watched
  );

  const report = useCallback(
    async (videoId: string, body: PlayerReport & { markWatched?: boolean }) => {
      if (!canTrack) return;
      try {
        const { data: result } = await send<{ data: ProgressResult }>(
          "PUT",
          `/api/progress/${videoId}`,
          body
        );
        setProgress((current) =>
          new Map(current).set(videoId, result.progress)
        );
        if (result.justCompleted) setCelebrate(true);
      } catch (error) {
        if (body.markWatched || body.ended) {
          toast.error(error instanceof Error ? error.message : String(error));
        } else {
          console.warn("[youtube] progress not saved", error);
        }
      }
    },
    [canTrack, send]
  );

  const select = (id: string) => {
    setSelectedId(id);
    setDrawerOpen(false);
  };

  if (!selected) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TvMinimalPlayIcon />
          </EmptyMedia>
          <EmptyTitle>No videos yet</EmptyTitle>
          <EmptyDescription>
            {canEdit
              ? "Add YouTube links to start this series."
              : "Check back soon: staff haven’t added videos to this channel yet."}
          </EmptyDescription>
        </EmptyHeader>
        {canEdit ? (
          <Button onClick={onEdit}>
            <PencilIcon aria-hidden />
            Edit series
          </Button>
        ) : null}
      </Empty>
    );
  }

  const selectedLocked = isLocked(selected.id);
  const selectedProgress: ProgressJson | undefined = progress.get(selected.id);
  const selectedWatched = watched.has(selected.id);
  const list = (
    <VideoList
      sections={data.sections}
      videos={videos}
      progress={progress}
      selectedId={selected.id}
      isLocked={isLocked}
      onSelect={select}
    />
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {celebrate ? (
          <Card role="status" className="border-primary/40">
            <CardContent className="flex items-center gap-3">
              <PartyPopperIcon
                className="text-primary size-6 shrink-0"
                aria-hidden
              />
              <div className="flex flex-col">
                <p className="font-medium">
                  You finished “{data.series.title}”!
                </p>
                <p className="text-muted-foreground text-sm">
                  {data.series.completionBadge
                    ? "Every video watched. Your badge is on your profile."
                    : "Every video watched. Nice work."}
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {selectedLocked ? (
          <div className="bg-muted flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl p-6 text-center">
            <LockIcon className="text-muted-foreground size-8" aria-hidden />
            <p className="font-medium">This video is locked</p>
            <p className="text-muted-foreground text-sm">
              Watch the previous video first.
            </p>
          </div>
        ) : (
          <YouTubePlayer
            key={selected.id}
            youtubeId={selected.youtubeId}
            resumeAt={
              selectedWatched ? null : resumePosition(selectedProgress ?? null)
            }
            onReport={(body) => void report(selected.id, body)}
            canMarkWatched={canTrack && !selectedWatched}
            onMarkWatched={() =>
              void report(selected.id, {
                position: selectedProgress?.positionSeconds ?? 0,
                duration: selectedProgress?.durationSeconds ?? 0,
                markWatched: true,
              })
            }
          />
        )}

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-tight">
              {selected.title}
            </h2>
            {selectedWatched ? (
              <Badge variant="secondary">
                <CheckIcon aria-hidden />
                Watched
              </Badge>
            ) : canTrack && !selectedLocked ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void report(selected.id, {
                    position: selectedProgress?.positionSeconds ?? 0,
                    duration: selectedProgress?.durationSeconds ?? 0,
                    markWatched: true,
                  })
                }
              >
                <CheckIcon aria-hidden />
                Mark as watched
              </Button>
            ) : null}
          </div>
          {selected.notes ? (
            <p className="text-muted-foreground text-sm whitespace-pre-line">
              {selected.notes}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="outline"
            disabled={!previous}
            onClick={() => previous && select(previous.id)}
          >
            <ChevronLeftIcon aria-hidden />
            Previous
          </Button>
          <Button
            variant="outline"
            className="lg:hidden"
            onClick={() => setDrawerOpen(true)}
          >
            <ListIcon aria-hidden />
            Videos · {counts.watched}/{counts.total}
          </Button>
          <Button
            disabled={!next || isLocked(next.id)}
            onClick={() => next && select(next.id)}
          >
            Next
            <ChevronRightIcon aria-hidden />
          </Button>
        </div>

        {next ? (
          <button
            type="button"
            disabled={isLocked(next.id)}
            onClick={() => select(next.id)}
            className="hover:bg-muted flex items-center gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          >
            <img
              src={next.thumbnailUrl}
              alt=""
              loading="lazy"
              className="aspect-video w-28 shrink-0 rounded object-cover"
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                Up next
              </span>
              <span className="line-clamp-2 text-sm font-medium">
                {next.title}
              </span>
              {isLocked(next.id) ? (
                <span className="text-muted-foreground flex items-center gap-1 text-xs">
                  <LockIcon className="size-3" aria-hidden />
                  Opens when you finish this one
                </span>
              ) : null}
            </span>
          </button>
        ) : null}
      </div>

      <aside className="hidden flex-col gap-4 lg:flex">
        <SeriesProgressBar watched={counts.watched} total={counts.total} />
        {list}
      </aside>

      <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{data.series.title}</DialogTitle>
            <DialogDescription className="sr-only">
              Pick a video
            </DialogDescription>
          </DialogHeader>
          <SeriesProgressBar watched={counts.watched} total={counts.total} />
          {list}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ExperienceContent({ celebrate }: { celebrate: boolean }) {
  // Community permissions from the token payload shape the UI; the API
  // enforces them.
  const claims = useViewerClaims();
  const result = useViewerJson<{ data: ExperienceData }>("/api/series");
  const [editing, setEditing] = useState(false);
  const [edited, setEdited] = useState(false);

  if (result.status === "loading" || !claims) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="aspect-video w-full" />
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

  const { data } = result.data;
  const canEdit = claims.role === "admin" && can(claims, "series.edit");
  const canTrack = can(claims, "progress.track");

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            {data.series.title}
          </h1>
          {data.series.description ? (
            <p className="text-muted-foreground max-w-2xl text-sm whitespace-pre-line">
              {data.series.description}
            </p>
          ) : null}
          {!canTrack ? (
            <p className="text-muted-foreground text-xs">
              Your progress isn’t saved in this channel.
            </p>
          ) : null}
        </div>
        {canEdit ? (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <PencilIcon aria-hidden />
            Edit series
          </Button>
        ) : null}
      </header>

      <SeriesPlayer
        data={data}
        canTrack={canTrack}
        canEdit={canEdit}
        onEdit={() => setEditing(true)}
        celebrateOnOpen={celebrate}
      />

      {canEdit ? (
        <Dialog
          open={editing}
          onOpenChange={(open) => {
            setEditing(open);
            if (!open && edited) {
              setEdited(false);
              result.reload();
            }
          }}
        >
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl md:max-w-3xl lg:max-w-4xl">
            <DialogHeader>
              <DialogTitle>Edit series</DialogTitle>
              <DialogDescription>
                Changes apply to this channel right away.
              </DialogDescription>
            </DialogHeader>
            <SeriesEditor
              basePath="/api/series"
              onChange={() => setEdited(true)}
            />
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

export function ExperienceView({ celebrate = false }: { celebrate?: boolean }) {
  return (
    <main className="flex flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <ExperienceContent celebrate={celebrate} />
      </FrameGate>
    </main>
  );
}
