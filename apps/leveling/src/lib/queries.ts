import { useCallback, useState } from "react";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { useViewerFetch } from "@repo/planeward/client";

import { readError } from "./api";
import type { AnnounceSettings } from "./levels/announce";
import type { Ladder } from "./levels/ladder";
import type { XpRules } from "./levels/xp";
import type {
  AnnounceTestJson,
  DashboardAnnounceJson,
  DashboardLadderJson,
  DashboardMembersJson,
  LeaderboardJson,
  LeaderboardPeriod,
  MeJson,
  SyncResultJson,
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
      return (await response.json()) as T;
    },
    [viewerFetch]
  );
}

export const queryKeys = {
  me: ["me"] as const,
  leaderboard: (period: LeaderboardPeriod) => ["leaderboard", period] as const,
  dashboard: ["dashboard"] as const,
  dashboardLadder: ["dashboard", "ladder"] as const,
  dashboardRules: ["dashboard", "rules"] as const,
  dashboardAnnounce: ["dashboard", "announce"] as const,
  dashboardMembers: (search: string, offset: number) =>
    ["dashboard", "members", search, offset] as const,
};

export function useMe() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: () => api<MeJson>("/api/me"),
  });
}

export function useLeaderboard(period: LeaderboardPeriod) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.leaderboard(period),
    queryFn: () => api<LeaderboardJson>(`/api/leaderboard?period=${period}`),
    placeholderData: keepPreviousData,
  });
}

export function useDashboardLadder() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboardLadder,
    queryFn: () => api<DashboardLadderJson>("/api/dashboard/ladder"),
  });
}

export function useSaveLadder() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ladder: Ladder) =>
      api<DashboardLadderJson>("/api/dashboard/ladder", {
        method: "PUT",
        body: { ladder },
      }),
    onSuccess: (data) =>
      queryClient.setQueryData(queryKeys.dashboardLadder, data),
  });
}

export function useDashboardRules() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboardRules,
    queryFn: () =>
      api<{ rules: XpRules }>("/api/dashboard/rules").then((r) => r.rules),
  });
}

export function useSaveRules() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (rules: XpRules) =>
      api<{ rules: XpRules }>("/api/dashboard/rules", {
        method: "PUT",
        body: rules,
      }).then((r) => r.rules),
    onSuccess: (rules) =>
      queryClient.setQueryData(queryKeys.dashboardRules, rules),
  });
}

export function useDashboardAnnounce() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboardAnnounce,
    queryFn: () => api<DashboardAnnounceJson>("/api/dashboard/announce"),
  });
}

export function useSaveAnnounce() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: AnnounceSettings) =>
      api<DashboardAnnounceJson>("/api/dashboard/announce", {
        method: "PUT",
        body: settings,
      }),
    onSuccess: (data) =>
      queryClient.setQueryData(queryKeys.dashboardAnnounce, data),
  });
}

export function useTestAnnounce() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      channelId: string;
      template: string;
      level: number;
    }) =>
      api<AnnounceTestJson>("/api/dashboard/announce/test", {
        method: "POST",
        body: input,
      }),
    // A test in the saved channel clears the recorded error.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboardAnnounce }),
  });
}

export function useDashboardMembers(search: string, offset: number) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboardMembers(search, offset),
    queryFn: () =>
      api<DashboardMembersJson>(
        `/api/dashboard/members?offset=${offset}&search=${encodeURIComponent(search)}`
      ),
    placeholderData: keepPreviousData,
  });
}

export function useAdjustXp() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { memberId: string; amount: number; reason: string }) =>
      api<{ xp: number }>("/api/dashboard/adjust", {
        method: "POST",
        body: input,
      }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
  });
}

export type SyncProgress = {
  running: boolean;
  /** Members re-checked so far, out of `total`. */
  done: number;
  total: number;
  phase: SyncResultJson["phase"] | null;
  error: string | null;
};

/**
 * Loops `POST /api/dashboard/sync` (badge definitions, then 25 members per
 * call) until nothing is pending. Each call is small, so a large community
 * never hits the Workers subrequest limit in one request.
 */
export function useLadderSync() {
  const api = useApi();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<SyncProgress>({
    running: false,
    done: 0,
    total: 0,
    phase: null,
    error: null,
  });

  const run = useCallback(
    async (pending: number) => {
      let total = pending;
      let done = 0;
      setProgress({ running: true, done, total, phase: null, error: null });
      try {
        for (;;) {
          const step = await api<SyncResultJson>("/api/dashboard/sync", {
            method: "POST",
          });
          total = Math.max(total, done + step.remaining);
          if (step.phase === "members") done = total - step.remaining;
          setProgress({
            running: step.remaining > 0 || step.phase === "badges",
            done,
            total,
            phase: step.phase,
            error: null,
          });
          if (step.phase === "members" && step.remaining === 0) break;
          // Defensive: a members step that made no progress would loop forever.
          if (step.phase === "members" && step.processed === 0) break;
        }
      } catch (error) {
        setProgress((current) => ({
          ...current,
          running: false,
          error: error instanceof Error ? error.message : String(error),
        }));
      } finally {
        setProgress((current) => ({ ...current, running: false }));
        await queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      }
    },
    [api, queryClient]
  );

  return { progress, run };
}
