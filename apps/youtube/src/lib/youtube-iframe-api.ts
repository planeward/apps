/// <reference types="youtube" />

declare global {
  interface Window {
    YT?: typeof YT;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API_SRC = "https://www.youtube.com/iframe_api";
/** Embeds come from the privacy-enhanced host. */
export const PLAYER_HOST = "https://www.youtube-nocookie.com";

/** Error codes for videos that can't play here: gone/private, or embedding off. */
export const UNPLAYABLE_ERRORS: ReadonlySet<number> = new Set([100, 101, 150]);

let loading: Promise<typeof YT> | null = null;

/**
 * Load the YouTube IFrame Player API once per page. Browser only; the
 * promise is reset after a failed load so a later player can try again.
 */
export function loadYouTubeIframeApi(): Promise<typeof YT> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  loading ??= new Promise<typeof YT>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = API_SRC;
    script.async = true;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Couldn't load the YouTube player."));
    };
    document.head.append(script);
  });
  return loading;
}
