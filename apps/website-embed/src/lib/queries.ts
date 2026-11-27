import { useCallback } from "react";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { useViewerFetch } from "@repo/planeward/client";

import { readError } from "./api";
import type { CodeFilter } from "./codes";
import type { EmbedConfigInput } from "./embed-config";
import type { FramabilityResult } from "./framability";
import type {
  CodeListJson,
  DashboardJson,
  EmbedConfigJson,
  EmbedViewJson,
  ImportResultJson,
  MemberOptionJson,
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

export const queryKeys = {
  embed: ["embed"] as const,
  dashboard: ["dashboard"] as const,
  channel: (channelId: string) => ["dashboard", "channel", channelId] as const,
  codes: (channelId: string) => ["dashboard", "codes", channelId] as const,
  codeList: (channelId: string, filter: CodeFilter, search: string) =>
    ["dashboard", "codes", channelId, filter, search] as const,
  members: (search: string) => ["dashboard", "members", search] as const,
};

/** The viewer's channel: site, code state, and pool health for admins. */
export function useEmbed() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.embed,
    queryFn: () =>
      api<{ data: EmbedViewJson }>("/api/embed").then((r) => r.data),
  });
}

export function useClaimCode() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<{ data: { code: string } }>("/api/code/claim", { method: "POST" }),
    // Success or a 409 (turned off, pool empty): the state changed either way.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.embed }),
  });
}

/** Where a config form saves and checks: in place, or a dashboard channel. */
export type ConfigTarget =
  { kind: "experience" } | { kind: "dashboard"; channelId: string };

export function useCheckUrl(target: ConfigTarget) {
  const api = useApi();
  return useMutation({
    mutationFn: (url: string) =>
      api<{ data: FramabilityResult }>(
        target.kind === "experience"
          ? "/api/embed/check"
          : "/api/dashboard/check",
        { method: "POST", body: { url } }
      ).then((r) => r.data),
  });
}

export function useSaveConfig(target: ConfigTarget) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: EmbedConfigInput) =>
      api<{ data: EmbedConfigJson }>(
        target.kind === "experience"
          ? "/api/embed"
          : `/api/dashboard/channels/${encodeURIComponent(target.channelId)}`,
        { method: "PUT", body: input }
      ).then((r) => r.data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.embed }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]),
  });
}

export function useDashboard() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: () =>
      api<{ data: DashboardJson }>("/api/dashboard").then((r) => r.data),
  });
}

export function useChannelConfig(channelId: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.channel(channelId),
    enabled,
    queryFn: () =>
      api<{
        data: {
          channelId: string;
          name: string | null;
          config: EmbedConfigJson | null;
        };
      }>(`/api/dashboard/channels/${encodeURIComponent(channelId)}`).then(
        (r) => r.data
      ),
  });
}

export function useCodeList(
  channelId: string,
  filter: CodeFilter,
  search: string
) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: queryKeys.codeList(channelId, filter, search),
    queryFn: ({ pageParam }) =>
      api<CodeListJson>(
        `/api/dashboard/channels/${encodeURIComponent(channelId)}/codes?${new URLSearchParams(
          { filter, search, offset: String(pageParam) }
        )}`
      ),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
  });
}

/** Refresh codes and dashboard counts after any pool change. */
function useInvalidatePool(channelId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.codes(channelId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
}

export function useImportCodes(channelId: string) {
  const api = useApi();
  const invalidate = useInvalidatePool(channelId);
  return useMutation({
    mutationFn: (text: string) =>
      api<{ data: ImportResultJson }>(
        `/api/dashboard/channels/${encodeURIComponent(channelId)}/codes`,
        { method: "POST", body: { text } }
      ).then((r) => r.data),
    onSuccess: invalidate,
  });
}

export type CodeActionInput =
  | { action: "revoke"; reason?: string }
  | { action: "restore" }
  | { action: "release" }
  | { action: "assign"; memberId: string }
  | { action: "delete" };

export function useCodeAction(channelId: string) {
  const api = useApi();
  const invalidate = useInvalidatePool(channelId);
  return useMutation({
    mutationFn: ({
      codeId,
      input,
    }: {
      codeId: string;
      input: CodeActionInput;
    }) =>
      input.action === "delete"
        ? api(`/api/dashboard/codes/${codeId}`, { method: "DELETE" })
        : api(`/api/dashboard/codes/${codeId}`, {
            method: "PATCH",
            body: input,
          }),
    onSettled: invalidate,
  });
}

export function useMemberSearch(search: string, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.members(search),
    enabled,
    queryFn: () =>
      api<{ data: MemberOptionJson[] }>(
        `/api/dashboard/members?search=${encodeURIComponent(search)}`
      ).then((r) => r.data),
  });
}
