import { useCallback } from "react";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { useViewerFetch } from "@repo/planeward/client";
import { MAX_IMAGE_BYTES } from "@repo/rich-text/images";

import { readError } from "./api";
import type {
  ChannelPageJson,
  MentionCandidateJson,
  ThreadDetailJson,
  ThreadListResponse,
} from "./types";

export type ThreadSort = "latest" | "top";

/** `viewerFetch` that throws the API's `{ error }` on a non-2xx response. */
export function useApi() {
  const viewerFetch = useViewerFetch();
  return useCallback(
    async <T = unknown>(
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
      if (!response.ok) throw new Error(await readError(response));
      if (response.status === 204) return undefined as T;
      return (await response.json()) as T;
    },
    [viewerFetch]
  );
}

export const queryKeys = {
  threads: ["threads"] as const,
  threadList: (sort: ThreadSort) => ["threads", "list", sort] as const,
  thread: (id: string) => ["threads", "detail", id] as const,
  channelPage: ["channel-page"] as const,
  dashboard: ["dashboard"] as const,
  dashboardThreads: (channelId: string | null) =>
    ["dashboard", "threads", channelId] as const,
};

export function useThreadList(sort: ThreadSort) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: queryKeys.threadList(sort),
    queryFn: ({ pageParam }) =>
      api<ThreadListResponse>(`/api/threads?sort=${sort}&offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
  });
}

export function useThread(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.thread(id),
    queryFn: () =>
      api<{ data: ThreadDetailJson }>(`/api/threads/${id}`).then((r) => r.data),
  });
}

export function useChannelPage() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.channelPage,
    queryFn: () =>
      api<{ data: ChannelPageJson }>("/api/channel").then((r) => r.data),
  });
}

export function useSaveChannelPage() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { title: string; description: string }) =>
      api<{ data: ChannelPageJson }>("/api/channel", {
        method: "PUT",
        body: input,
      }).then((r) => r.data),
    onSuccess: (page) => queryClient.setQueryData(queryKeys.channelPage, page),
  });
}

/** Member search for @mentions. */
export function useMemberSearch() {
  const api = useApi();
  return useCallback(
    (query: string) =>
      api<{ data: MentionCandidateJson[] }>(
        `/api/members/search?q=${encodeURIComponent(query)}`
      ).then((r) => r.data),
    [api]
  );
}

/** Upload one image file; resolves to its upload id and a presigned link. */
export function useUploadImage() {
  const viewerFetch = useViewerFetch();
  return useCallback(
    async (file: File): Promise<{ id: string; url: string | null }> => {
      if (file.size > MAX_IMAGE_BYTES) {
        throw new Error(`${file.name || "That image"} is over 5 MB.`);
      }
      const response = await viewerFetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!response.ok) throw new Error(await readError(response));
      const { data } = (await response.json()) as {
        data: { id: string; url: string | null };
      };
      return data;
    },
    [viewerFetch]
  );
}

/**
 * A mutation that refreshes every thread query when it settles, so lists,
 * counts and the open thread stay in step.
 */
export function useThreadMutation<TInput, TResult = unknown>(
  run: (api: ReturnType<typeof useApi>, input: TInput) => Promise<TResult>
) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => run(api, input),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.threads }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]),
  });
}
