import { CheckCircle2Icon, LockIcon, PlayIcon } from "lucide-react";

import { cn } from "@repo/ui/lib/utils";

import { formatTimestamp } from "@/lib/duration";
import { groupVideos } from "@/lib/ordering";
import type { ProgressJson, SectionJson, VideoJson } from "@/lib/types";

/** Sections and videos with thumbnail, duration, watched tick and lock. */
export function VideoList({
  sections,
  videos,
  progress,
  selectedId,
  isLocked,
  onSelect,
}: {
  sections: SectionJson[];
  videos: VideoJson[];
  progress: ReadonlyMap<string, ProgressJson>;
  selectedId: string | null;
  isLocked: (videoId: string) => boolean;
  onSelect: (videoId: string) => void;
}) {
  const groups = groupVideos(sections, videos);
  return (
    <nav aria-label="Videos" className="flex flex-col gap-4">
      {groups.map((group) => (
        <section
          key={group.section?.id ?? "unsectioned"}
          className="flex flex-col gap-1"
        >
          {group.section ? (
            <h3 className="text-muted-foreground px-2 text-xs font-semibold tracking-wide uppercase">
              {group.section.title}
            </h3>
          ) : null}
          <ol className="flex flex-col gap-1">
            {group.videos.map((video) => {
              const row = progress.get(video.id);
              const watched = Boolean(row?.watchedAt);
              const locked = isLocked(video.id);
              const selected = video.id === selectedId;
              const duration =
                video.durationSeconds || row?.durationSeconds || null;
              return (
                <li key={video.id}>
                  <button
                    type="button"
                    disabled={locked}
                    aria-current={selected ? "true" : undefined}
                    onClick={() => onSelect(video.id)}
                    className={cn(
                      "hover:bg-muted flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                      selected && "bg-muted"
                    )}
                  >
                    <span className="relative shrink-0">
                      <img
                        src={video.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        className="aspect-video w-24 rounded object-cover"
                      />
                      {duration ? (
                        <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 text-[0.65rem] font-medium text-white tabular-nums">
                          {formatTimestamp(duration)}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="line-clamp-2 text-sm font-medium">
                        {video.title}
                      </span>
                      {row && !watched && row.durationSeconds > 0 ? (
                        <span
                          className="bg-muted-foreground/20 h-1 w-full overflow-hidden rounded-full"
                          aria-hidden
                        >
                          <span
                            className="bg-primary block h-full"
                            style={{
                              width: `${Math.min(100, (row.maxWatchedSeconds / row.durationSeconds) * 100)}%`,
                            }}
                          />
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0">
                      {locked ? (
                        <LockIcon
                          className="text-muted-foreground size-4"
                          aria-label="Locked"
                        />
                      ) : watched ? (
                        <CheckCircle2Icon
                          className="size-4 text-emerald-600 dark:text-emerald-400"
                          aria-label="Watched"
                        />
                      ) : selected ? (
                        <PlayIcon className="size-4" aria-label="Playing" />
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </nav>
  );
}

/** "7 of 12 watched" with a bar. */
export function SeriesProgressBar({
  watched,
  total,
}: {
  watched: number;
  total: number;
}) {
  const percent = total > 0 ? Math.round((watched / total) * 100) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={watched}
        aria-label="Series progress"
        className="bg-muted h-2 w-full overflow-hidden rounded-full"
      >
        <div
          className="bg-primary h-full transition-[width] duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-muted-foreground text-sm tabular-nums">
        {watched} of {total} watched
      </p>
    </div>
  );
}
