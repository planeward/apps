import { useEffect, useRef, useState } from "react";

import {
  CheckIcon,
  ExternalLinkIcon,
  PlayIcon,
  RotateCcwIcon,
} from "lucide-react";

import { Button, buttonVariants } from "@repo/ui/components/button";

import { formatTimestamp } from "@/lib/duration";
import { HEARTBEAT_MS } from "@/lib/progress";
import {
  loadYouTubeIframeApi,
  PLAYER_HOST,
  UNPLAYABLE_ERRORS,
} from "@/lib/youtube-iframe-api";
import { watchUrl } from "@/lib/youtube-url";

export type PlayerReport = {
  position: number;
  duration: number;
  ended?: boolean;
};

type PlayerStatus = "loading" | "ready" | "unplayable" | "failed";

/**
 * One YouTube video through the IFrame Player API on youtube-nocookie.com.
 * Reports progress every 15 s while playing, and on pause and end. Videos
 * that can't be embedded (errors 100, 101, 150) get a "Watch on YouTube"
 * link and "Mark as watched" instead. Render it with `key={videoId}` so
 * each video starts with fresh state.
 */
export function YouTubePlayer({
  youtubeId,
  resumeAt,
  onReport,
  onMarkWatched,
  canMarkWatched,
}: {
  youtubeId: string;
  /** Offer "Continue from m:ss?" at this position. */
  resumeAt: number | null;
  onReport: (report: PlayerReport) => void;
  onMarkWatched: () => void;
  canMarkWatched: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YT.Player | null>(null);
  const reportRef = useRef(onReport);
  const [status, setStatus] = useState<PlayerStatus>("loading");
  const [askResume, setAskResume] = useState(resumeAt !== null);

  useEffect(() => {
    reportRef.current = onReport;
  }, [onReport]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let heartbeat: number | undefined;
    let playing = false;
    const target = document.createElement("div");
    host.replaceChildren(target);

    const report = (ended = false) => {
      const player = playerRef.current;
      if (!player?.getCurrentTime) return;
      reportRef.current({
        position: player.getCurrentTime(),
        duration: player.getDuration(),
        ...(ended ? { ended: true } : {}),
      });
    };
    const stopHeartbeat = () => {
      window.clearInterval(heartbeat);
      heartbeat = undefined;
    };

    loadYouTubeIframeApi()
      .then((api) => {
        if (cancelled) return;
        playerRef.current = new api.Player(target, {
          host: PLAYER_HOST,
          videoId: youtubeId,
          width: "100%",
          height: "100%",
          playerVars: {
            rel: 0,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (!cancelled) setStatus("ready");
            },
            onError: (event) => {
              if (cancelled) return;
              stopHeartbeat();
              setStatus(
                UNPLAYABLE_ERRORS.has(event.data) ? "unplayable" : "failed"
              );
            },
            onStateChange: (event) => {
              if (event.data === api.PlayerState.PLAYING) {
                playing = true;
                setAskResume(false);
                if (heartbeat === undefined) {
                  heartbeat = window.setInterval(() => report(), HEARTBEAT_MS);
                }
              } else if (event.data === api.PlayerState.PAUSED) {
                playing = false;
                stopHeartbeat();
                report();
              } else if (event.data === api.PlayerState.ENDED) {
                playing = false;
                stopHeartbeat();
                report(true);
              }
            },
          },
        });
      })
      .catch((error: unknown) => {
        console.error("[youtube]", error);
        if (!cancelled) setStatus("failed");
      });

    return () => {
      cancelled = true;
      stopHeartbeat();
      if (playing) report();
      playerRef.current?.destroy?.();
      playerRef.current = null;
      host.replaceChildren();
    };
  }, [youtubeId]);

  function resume() {
    setAskResume(false);
    const player = playerRef.current;
    if (resumeAt !== null && player?.seekTo) {
      player.seekTo(resumeAt, true);
      player.playVideo();
    }
  }

  function startOver() {
    setAskResume(false);
    playerRef.current?.playVideo?.();
  }

  const unplayable = status === "unplayable" || status === "failed";

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
      <div
        ref={hostRef}
        className="absolute inset-0 [&_iframe]:size-full"
        hidden={unplayable}
      />
      {unplayable ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-900 p-6 text-center text-white">
          <p className="font-medium">
            {status === "unplayable"
              ? "This video can’t be played here."
              : "The player didn’t load."}
          </p>
          <p className="max-w-sm text-sm text-white/70">
            {status === "unplayable"
              ? "Its owner turned off embedding, or it’s private. Watch it on YouTube, then come back and mark it as watched."
              : "Watch it on YouTube instead, or reload to try again."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <a
              href={watchUrl(youtubeId)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "secondary" })}
            >
              <ExternalLinkIcon aria-hidden />
              Watch on YouTube
            </a>
            {canMarkWatched ? (
              <Button variant="outline" onClick={onMarkWatched}>
                <CheckIcon aria-hidden />
                Mark as watched
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      {askResume && resumeAt !== null && status === "ready" ? (
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 bg-black/75 p-3 text-white">
          <p className="text-sm font-medium">
            Continue from {formatTimestamp(resumeAt)}?
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={resume}>
              <PlayIcon aria-hidden />
              Continue
            </Button>
            <Button size="sm" variant="secondary" onClick={startOver}>
              <RotateCcwIcon aria-hidden />
              Start over
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
