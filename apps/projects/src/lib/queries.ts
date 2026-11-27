import { useCallback } from "react";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { useViewerFetch } from "@repo/planeward/client";

import { readError } from "./api";
import { applyTaskUpdate } from "./board-state";
import type { DueRange } from "./due";
import { reindex } from "./ordering";
import type {
  CreateProjectInput,
  CreateStatusInput,
  CreateTaskInput,
  UpdateProjectInput,
  UpdateStatusInput,
  UpdateTaskInput,
} from "./task-input";
import type {
  DashboardStats,
  InstallationJson,
  MyTasksResponse,
  ProjectJson,
  SharedBoardJson,
  SharedProjectJson,
  StatusJson,
  TaskJson,
  WebhookDeliveryJson,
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

export type ProjectListKind = "active" | "archived";

export const queryKeys = {
  projects: ["projects"] as const,
  projectList: (kind: ProjectListKind) => ["projects", "list", kind] as const,
  project: (id: string) => ["projects", "detail", id] as const,
  statuses: (projectId: string) => ["statuses", projectId] as const,
  tasks: (projectId: string) => ["tasks", projectId] as const,
  myTasks: ["my-tasks"] as const,
  myTasksRange: (range: DueRange) => ["my-tasks", range] as const,
  dashboard: ["dashboard"] as const,
  sharedProjects: (owner: string | null) =>
    ["dashboard", "projects", owner] as const,
  sharedProject: (id: string) => ["dashboard", "project", id] as const,
};

type Data<T> = { data: T };

export function useProjects(kind: ProjectListKind) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.projectList(kind),
    queryFn: () =>
      api<Data<ProjectJson[]>>(
        kind === "archived" ? "/api/projects?archived=true" : "/api/projects"
      ).then((r) => r.data),
  });
}

export function useProject(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.project(id),
    queryFn: () =>
      api<Data<ProjectJson>>(`/api/projects/${id}`).then((r) => r.data),
  });
}

export function useStatuses(projectId: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.statuses(projectId),
    queryFn: () =>
      api<Data<StatusJson[]>>(`/api/projects/${projectId}/statuses`).then(
        (r) => r.data
      ),
  });
}

export function useTasks(projectId: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.tasks(projectId),
    queryFn: () =>
      api<Data<TaskJson[]>>(`/api/projects/${projectId}/tasks`).then(
        (r) => r.data
      ),
  });
}

export function useMyTasks(range: DueRange) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.myTasksRange(range),
    queryFn: () => api<MyTasksResponse>(`/api/my-tasks?range=${range}`),
  });
}

/** Everything a board write can change: lists, stats, columns, tasks. */
function refreshBoards(queryClient: QueryClient, projectId?: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.projects }),
    queryClient.invalidateQueries({ queryKey: queryKeys.myTasks }),
    ...(projectId
      ? [
          queryClient.invalidateQueries({
            queryKey: queryKeys.tasks(projectId),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.statuses(projectId),
          }),
        ]
      : []),
  ]);
}

export function useCreateProject() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) =>
      api<Data<ProjectJson>>("/api/projects", {
        method: "POST",
        body: input,
      }).then((r) => r.data),
    onSettled: () => refreshBoards(queryClient),
  });
}

export function useUpdateProject(id: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProjectInput) =>
      api<Data<ProjectJson>>(`/api/projects/${id}`, {
        method: "PATCH",
        body: input,
      }).then((r) => r.data),
    onSuccess: (project) =>
      queryClient.setQueryData(queryKeys.project(id), project),
    onSettled: () => refreshBoards(queryClient),
  });
}

export function useDeleteProject(id: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/api/projects/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: queryKeys.project(id) });
      queryClient.removeQueries({ queryKey: queryKeys.tasks(id) });
      queryClient.removeQueries({ queryKey: queryKeys.statuses(id) });
    },
    onSettled: () => refreshBoards(queryClient),
  });
}

/** Saves a new grid order, showing it right away. */
export function useReorderProjects() {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = queryKeys.projectList("active");
  return useMutation({
    mutationFn: (ids: string[]) =>
      api("/api/projects/reorder", { method: "POST", body: { ids } }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ProjectJson[]>(key);
      if (previous) {
        const byId = new Map(previous.map((project) => [project.id, project]));
        queryClient.setQueryData(
          key,
          ids.flatMap((id) => byId.get(id) ?? [])
        );
      }
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.projects }),
  });
}

export function useCreateStatus(projectId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateStatusInput) =>
      api<Data<StatusJson>>(`/api/projects/${projectId}/statuses`, {
        method: "POST",
        body: input,
      }).then((r) => r.data),
    onSettled: () => refreshBoards(queryClient, projectId),
  });
}

export function useUpdateStatus(projectId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateStatusInput & { id: string }) =>
      api<Data<StatusJson>>(`/api/statuses/${id}`, {
        method: "PATCH",
        body: input,
      }).then((r) => r.data),
    onSettled: () => refreshBoards(queryClient, projectId),
  });
}

/** Saves a new column order, showing it right away. */
export function useReorderStatuses(projectId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = queryKeys.statuses(projectId);
  return useMutation({
    mutationFn: (ids: string[]) =>
      api<Data<StatusJson[]>>(`/api/projects/${projectId}/statuses/reorder`, {
        method: "POST",
        body: { ids },
      }).then((r) => r.data),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<StatusJson[]>(key);
      if (previous) {
        const byId = new Map(previous.map((status) => [status.id, status]));
        queryClient.setQueryData(
          key,
          reindex(ids).flatMap(({ id, rank }) => {
            const status = byId.get(id);
            return status ? [{ ...status, rank }] : [];
          })
        );
      }
      return { previous };
    },
    onError: (_error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useDeleteStatus(projectId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, moveTo }: { id: string; moveTo?: string }) =>
      api(`/api/statuses/${id}`, {
        method: "DELETE",
        body: moveTo ? { moveTo } : {},
      }),
    onSettled: () => refreshBoards(queryClient, projectId),
  });
}

export function useCreateTask(projectId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTaskInput) =>
      api<Data<TaskJson>>(`/api/projects/${projectId}/tasks`, {
        method: "POST",
        body: input,
      }).then((r) => r.data),
    onSettled: () => refreshBoards(queryClient, projectId),
  });
}

/** Edit or move a task, updating the board right away. */
export function useUpdateTask(projectId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const key = queryKeys.tasks(projectId);
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateTaskInput & { id: string }) =>
      api<Data<TaskJson>>(`/api/tasks/${id}`, {
        method: "PATCH",
        body: input,
      }).then((r) => r.data),
    onMutate: async ({ id, ...input }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<TaskJson[]>(key);
      const statuses =
        queryClient.getQueryData<StatusJson[]>(queryKeys.statuses(projectId)) ??
        [];
      if (previous) {
        queryClient.setQueryData(
          key,
          applyTaskUpdate(previous, statuses, id, input)
        );
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => refreshBoards(queryClient, projectId),
  });
}

/** Edit a task from My tasks, where the project's board may not be loaded. */
export function useUpdateAnyTask() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...input
    }: UpdateTaskInput & { id: string; projectId: string }) =>
      api<Data<TaskJson>>(`/api/tasks/${id}`, {
        method: "PATCH",
        body: input,
      }).then((r) => r.data),
    onSettled: (_data, _error, input) =>
      refreshBoards(queryClient, input.projectId),
  });
}

export function useDeleteTask(projectId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/tasks/${id}`, { method: "DELETE" }),
    onSettled: () => refreshBoards(queryClient, projectId),
  });
}

export type DashboardResponse = {
  installation: InstallationJson | null;
  deliveries: WebhookDeliveryJson[];
  stats: DashboardStats;
};

export function useDashboard() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: () =>
      api<Data<DashboardResponse>>("/api/dashboard").then((r) => r.data),
  });
}

export function useSharedProjects(owner: string | null) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.sharedProjects(owner),
    queryFn: () =>
      api<Data<SharedProjectJson[]>>(
        owner
          ? `/api/dashboard/projects?owner=${encodeURIComponent(owner)}`
          : "/api/dashboard/projects"
      ).then((r) => r.data),
  });
}

export function useSharedProject(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.sharedProject(id),
    queryFn: () =>
      api<Data<SharedBoardJson>>(`/api/dashboard/projects/${id}`).then(
        (r) => r.data
      ),
  });
}

/** Surface a failed mutation. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
