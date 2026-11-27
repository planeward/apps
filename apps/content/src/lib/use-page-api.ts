import { useCallback, useMemo } from "react";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";

import { useViewerFetch } from "@repo/planeward/client";
import { MAX_IMAGE_BYTES } from "@repo/rich-text/images";

import type {
  ChannelJson,
  ConflictJson,
  DraftJson,
  PageJson,
  RevisionJson,
  RevisionSummaryJson,
} from "./types";

/** A failed API call, with the response body (e.g. a 409's `currentVersion`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown
  ) {
    super(message);
  }

  /** The 409 body for a stale `baseVersion`, or null. */
  get conflict(): ConflictJson | null {
    return this.status === 409 ? (this.body as ConflictJson) : null;
  }
}

async function failure(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as {
    error?: unknown;
  } | null;
  const message =
    typeof body?.error === "string"
      ? body.error
      : `${response.status} ${response.statusText}`.trim();
  return new ApiError(response.status, message, body);
}

/** `viewerFetch` for JSON `{ data }` responses; throws `ApiError`. */
export function useApi() {
  const viewerFetch = useViewerFetch();
  return useCallback(
    async <T>(
      url: string,
      init?: { method?: string; body?: unknown }
    ): Promise<T> => {
      const response = await viewerFetch(url, {
        method: init?.method ?? "GET",
        ...(init?.body === undefined
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(init.body),
            }),
      });
      if (!response.ok) throw await failure(response);
      return ((await response.json()) as { data: T }).data;
    },
    [viewerFetch]
  );
}

/** `/api/dashboard/channels`: the installation's channels and their status. */
export function useChannels() {
  const api = useApi();
  return useQuery({
    queryKey: ["channels"],
    queryFn: () => api<ChannelJson[]>("/api/dashboard/channels"),
  });
}

/**
 * The page API at `basePath`: `/api/page` in the experience, or
 * `/api/dashboard/channels/<id>` on the dashboard. The routes behind both
 * take the same requests.
 */
export function usePageApi(basePath: string) {
  const api = useApi();
  const viewerFetch = useViewerFetch();
  const queryClient = useQueryClient();

  return useMemo(() => {
    const keys = {
      all: [basePath] as QueryKey,
      page: [basePath, "page"] as QueryKey,
      draft: [basePath, "draft"] as QueryKey,
      revisions: [basePath, "revisions"] as QueryKey,
      revision: (id: string) => [basePath, "revisions", id] as QueryKey,
    };

    /** Refresh this page's queries and the dashboard's channel list. */
    const refresh = () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.all }),
        queryClient.invalidateQueries({ queryKey: ["channels"] }),
      ]);

    return {
      keys,
      refresh,
      page: () => ({
        queryKey: keys.page,
        queryFn: () => api<PageJson>(basePath),
      }),
      draft: () => ({
        queryKey: keys.draft,
        queryFn: () => api<DraftJson>(`${basePath}/draft`),
      }),
      revisions: () => ({
        queryKey: keys.revisions,
        queryFn: () => api<RevisionSummaryJson[]>(`${basePath}/revisions`),
      }),
      revision: (id: string) => ({
        queryKey: keys.revision(id),
        queryFn: () => api<RevisionJson>(`${basePath}/revisions/${id}`),
      }),
      saveDraft: (input: {
        title: string;
        content: unknown;
        baseVersion: number;
      }) =>
        api<{ version: number; updatedAt: string }>(`${basePath}/draft`, {
          method: "PUT",
          body: input,
        }),
      publish: (baseVersion: number) =>
        api<{ number: number }>(`${basePath}/publish`, {
          method: "POST",
          body: { baseVersion },
        }),
      discard: (baseVersion: number) =>
        api<{ version: number }>(`${basePath}/discard`, {
          method: "POST",
          body: { baseVersion },
        }),
      restore: (id: string, baseVersion: number) =>
        api<{ version: number }>(`${basePath}/revisions/${id}/restore`, {
          method: "POST",
          body: { baseVersion },
        }),
      /** Upload one image; resolves to its upload id and a presigned link. */
      upload: async (
        file: File
      ): Promise<{ id: string; url: string | null }> => {
        if (file.size > MAX_IMAGE_BYTES) {
          throw new Error(`${file.name || "That image"} is over 5 MB.`);
        }
        const response = await viewerFetch(`${basePath}/uploads`, {
          method: "POST",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });
        if (!response.ok) throw await failure(response);
        return (
          (await response.json()) as {
            data: { id: string; url: string | null };
          }
        ).data;
      },
    };
  }, [api, basePath, queryClient, viewerFetch]);
}

export type PageApi = ReturnType<typeof usePageApi>;

/** The published page (and, for editors, its status). */
export function usePage(pageApi: PageApi) {
  return useQuery(pageApi.page());
}

export function useDraft(pageApi: PageApi) {
  // An editor's draft is theirs while it's open; don't refetch over it.
  return useQuery({
    ...pageApi.draft(),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

export function useRevisions(pageApi: PageApi, enabled: boolean) {
  return useQuery({ ...pageApi.revisions(), enabled });
}

export function useRevision(pageApi: PageApi, id: string | null) {
  return useQuery({
    ...pageApi.revision(id ?? ""),
    enabled: id !== null,
  });
}

/** A page write that refreshes the page's queries when it settles. */
export function usePageMutation<TInput, TResult>(
  pageApi: PageApi,
  run: (input: TInput) => Promise<TResult>
) {
  return useMutation({
    mutationFn: run,
    onSettled: () => pageApi.refresh(),
  });
}
