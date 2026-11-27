import { useId, useState } from "react";

import { TvMinimalPlayIcon } from "lucide-react";

import { can } from "@repo/planeward/client";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Label } from "@repo/ui/components/label";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";

import type { ChannelJson } from "@/lib/types";
import { useViewerClaims } from "@/lib/use-viewer-claims";
import { useViewerJson } from "@/lib/use-viewer-json";

import { DashboardOverview } from "./dashboard-overview";
import { FrameGate } from "./frame-gate";
import { ProgressReport } from "./progress-report";
import { SeriesEditor } from "./series-editor";

function channelLabel(channel: ChannelJson): string {
  return channel.name ?? `Channel ${channel.channelId}`;
}

function ChannelSeries({ canManage }: { canManage: boolean }) {
  const id = useId();
  const result = useViewerJson<{ data: ChannelJson[] }>(
    "/api/dashboard/channels"
  );
  const [picked, setPicked] = useState<string | null>(null);

  if (result.status === "loading") return <Skeleton className="h-64 w-full" />;
  if (result.status === "error") {
    return (
      <p role="alert" className="text-destructive text-sm">
        {result.error}
      </p>
    );
  }

  const channels = result.data.data;
  if (channels.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TvMinimalPlayIcon />
          </EmptyMedia>
          <EmptyTitle>No channels yet</EmptyTitle>
          <EmptyDescription>
            Add the app to your community as a channel. It shows up here once
            Planeward sends <code>app.channel_added</code>, or once someone
            opens it.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const channel =
    channels.find((entry) => entry.channelId === picked) ?? channels[0]!;
  const basePath = `/api/dashboard/channels/${encodeURIComponent(channel.channelId)}/series`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5 sm:max-w-sm">
        <Label htmlFor={id}>Channel</Label>
        <select
          id={id}
          value={channel.channelId}
          onChange={(event) => setPicked(event.target.value)}
          className="border-input bg-background dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 h-8 rounded-lg border px-2.5 text-sm outline-none focus-visible:ring-[3px]"
        >
          {channels.map((entry) => (
            <option key={entry.channelId} value={entry.channelId}>
              {channelLabel(entry)}
              {entry.videoCount > 0 ? ` (${entry.videoCount} videos)` : ""}
            </option>
          ))}
        </select>
      </div>
      <Tabs defaultValue="videos" key={channel.channelId}>
        <TabsList>
          <TabsTrigger value="videos">Videos</TabsTrigger>
          <TabsTrigger value="progress">Progress</TabsTrigger>
        </TabsList>
        <TabsContent value="videos">
          <SeriesEditor
            basePath={basePath}
            readOnly={!canManage}
            onChange={result.reload}
          />
        </TabsContent>
        <TabsContent value="progress">
          <ProgressReport basePath={basePath} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function DashboardContent() {
  // UI gate only; every dashboard API route also requires role "admin", and
  // writes the dashboard permission `videos.manage`.
  const claims = useViewerClaims();

  if (!claims) return <Skeleton className="h-48 w-full" />;

  if (claims.role !== "admin") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Staff only</CardTitle>
          <CardDescription>
            The dashboard is for workspace staff.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">YouTube</h1>
        <p className="text-muted-foreground text-sm">
          A video series per channel, watched like a course.
        </p>
      </header>
      <ChannelSeries canManage={can(claims, "videos.manage")} />
      <DashboardOverview />
    </>
  );
}

export function DashboardView() {
  return (
    <main className="flex flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <DashboardContent />
      </FrameGate>
    </main>
  );
}
