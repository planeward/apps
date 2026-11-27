import { useCallback } from "react";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { useViewerFetch } from "@repo/planeward/client";

import { readError } from "./api";
import type {
  DashboardChannelsResponse,
  DashboardPollListResponse,
  OptionVotersJson,
  PollListResponse,
} from "./types";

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

export type Api = ReturnType<typeof useApi>;

export const queryKeys = {
  polls: ["polls"] as const,
  voters: (pollId: string) => ["polls", "voters", pollId] as const,
  dashboard: ["dashboard"] as const,
  dashboardStats: ["dashboard", "stats"] as const,
  dashboardChannels: ["dashboard", "channels"] as const,
  dashboardPolls: (channelId: string | null) =>
    ["dashboard", "polls", channelId] as const,
};

export function usePollList() {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: queryKeys.polls,
    queryFn: ({ pageParam }) =>
      api<PollListResponse>(`/api/polls?offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
  });
}

export function useVoters(pollId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.voters(pollId),
    queryFn: () =>
      api<{ data: OptionVotersJson[] }>(`/api/polls/${pollId}/voters`).then(
        (r) => r.data
      ),
    enabled,
  });
}

export function useDashboardChannels() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboardChannels,
    queryFn: () =>
      api<DashboardChannelsResponse>("/api/dashboard/channels").then(
        (r) => r.data
      ),
  });
}

export function useDashboardPolls(channelId: string | null) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: queryKeys.dashboardPolls(channelId),
    queryFn: ({ pageParam }) =>
      api<DashboardPollListResponse>(
        `/api/dashboard/polls?offset=${pageParam}${channelId ? `&channelId=${encodeURIComponent(channelId)}` : ""}`
      ),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
  });
}

/**
 * A mutation that refreshes every poll query when it settles, so lists,
 * results and dashboard stats stay in step.
 */
export function usePollMutation<TInput, TResult = unknown>(
  run: (api: Api, input: TInput) => Promise<TResult>
) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: TInput) => run(api, input),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.polls }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]),
  });
}
