import { useCallback, useEffect, useState } from "react";

import { useViewerFetch } from "@repo/planeward/client";

import { readError } from "./api";

export type ViewerJson<T> =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ok"; data: T };

/**
 * GET a JSON endpoint of this app with the viewer token, on mount and when
 * `url` changes. `reload` fetches again; `setData` swaps in a fresh body,
 * for example the one a write returned.
 */
export function useViewerJson<T>(url: string | null): ViewerJson<T> & {
  reload: () => void;
  setData: (data: T) => void;
} {
  const viewerFetch = useViewerFetch();
  const [state, setState] = useState<ViewerJson<T>>({ status: "loading" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (url === null) return;
    let cancelled = false;
    (async () => {
      try {
        const response = await viewerFetch(url);
        if (!response.ok) throw new Error(await readError(response));
        const data = (await response.json()) as T;
        if (!cancelled) setState({ status: "ok", data });
      } catch (error) {
        if (!cancelled) {
          setState({
            status: "error",
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, viewerFetch, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const setData = useCallback(
    (data: T) => setState({ status: "ok", data }),
    []
  );
  return { ...state, reload, setData };
}

/** Send JSON to this app with the viewer token; throws the API's `{ error }`. */
export function useViewerSend() {
  const viewerFetch = useViewerFetch();
  return useCallback(
    async <T>(method: string, url: string, body?: unknown): Promise<T> => {
      const response = await viewerFetch(url, {
        method,
        ...(body === undefined
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }),
      });
      if (!response.ok) throw new Error(await readError(response));
      return (await response.json()) as T;
    },
    [viewerFetch]
  );
}
