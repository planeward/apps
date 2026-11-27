import type {
  Installation,
  SeriesSection,
  SeriesSource,
  Video,
  ViewerKind,
  WebhookDelivery,
} from "@/db";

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

export type SeriesJson = {
  /** False until staff save or add something; the rest are defaults then. */
  exists: boolean;
  title: string;
  description: string;
  source: SeriesSource;
  playlistId: string | null;
  sequential: boolean;
  completionBadge: boolean;
  syncedAt: string | null;
};

export type SectionJson = Pick<SeriesSection, "id" | "title" | "sortOrder">;

export type VideoJson = Json<
  Pick<
    Video,
    | "id"
    | "sectionId"
    | "youtubeId"
    | "title"
    | "thumbnailUrl"
    | "durationSeconds"
    | "notes"
    | "sortOrder"
    | "removedFromPlaylistAt"
  >
>;

/** What the series editor reads, from the dashboard or in place. */
export type EditorData = {
  series: SeriesJson;
  sections: SectionJson[];
  videos: VideoJson[];
  /** `YOUTUBE_API_KEY` is set, so playlist import and sync work. */
  importAvailable: boolean;
};

export type ProgressJson = {
  videoId: string;
  positionSeconds: number;
  maxWatchedSeconds: number;
  durationSeconds: number;
  watchedAt: string | null;
};

/** `GET /api/series`: the series plus the viewer's own progress. */
export type ExperienceData = EditorData & {
  progress: ProgressJson[];
  completedAt: string | null;
};

/** `PUT /api/progress/$videoId`. */
export type ProgressResult = {
  progress: ProgressJson;
  watched: number;
  total: number;
  complete: boolean;
  /** This report finished the series. */
  justCompleted: boolean;
};

export type ChannelJson = {
  channelId: string;
  name: string | null;
  seriesTitle: string | null;
  videoCount: number;
};

export type FunnelRow = {
  videoId: string;
  title: string;
  started: number;
  watched: number;
};

export type MemberProgressRow = {
  viewerKind: ViewerKind;
  viewerId: string;
  name: string;
  watched: number;
  completedAt: string | null;
  lastActiveAt: string;
};

export type ProgressReportJson = {
  total: number;
  funnel: FunnelRow[];
  members: MemberProgressRow[];
  memberCount: number;
  page: number;
  pageSize: number;
};
