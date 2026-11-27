import type {
  Installation,
  Project,
  ProjectStatus,
  Task,
  WebhookDelivery,
} from "@/db";

import type { DueRange } from "./due";
import type { ProjectStats } from "./stats";

/** A row after `Response.json`: dates arrive as ISO strings. */
export type Json<T> = {
  [K in keyof T]: T[K] extends Date
    ? string
    : T[K] extends Date | null
      ? string | null
      : T[K];
};

export type InstallationJson = Json<Installation>;
export type WebhookDeliveryJson = Json<WebhookDelivery>;

/** A project as its owner sees it: no installation or owner ids. */
export type ProjectJson = Json<
  Omit<Project, "installationId" | "ownerKind" | "ownerId">
> & { stats: ProjectStats };

export type StatusJson = Json<Omit<ProjectStatus, "installationId">>;

export type TaskJson = Json<Omit<Task, "installationId">>;

export type MyTaskJson = TaskJson & {
  projectName: string;
  projectColor: string;
  statusName: string;
  statusType: ProjectStatus["type"];
  /** The project's first `DONE`-type column, if it has one. */
  doneStatusId: string | null;
};

export type MyTasksResponse = {
  data: MyTaskJson[];
  range: DueRange;
  today: string;
};

/** A shared project on the dashboard, with its owner. */
export type SharedProjectJson = ProjectJson & {
  owner: string;
};

export type SharedBoardJson = {
  project: SharedProjectJson;
  statuses: StatusJson[];
  tasks: TaskJson[];
};

export type DashboardStats = {
  activeProjects: number;
  owners: number;
  sharedProjects: number;
  openTasks: number;
};
