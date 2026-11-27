import { can } from "@repo/planeward/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";
import { cn } from "@repo/ui/lib/utils";

import type { ChannelJson } from "@/lib/types";
import { useChannels, usePageApi } from "@/lib/use-page-api";
import { useViewerClaims } from "@/lib/use-viewer-claims";

import { DashboardSetupCards } from "./dashboard-overview";
import { FrameGate } from "./frame-gate";
import { PageEditor } from "./page/page-editor";
import { StatusBadge } from "./page/status-badge";

function channelLabel(channel: ChannelJson): string {
  return channel.name ?? `Channel ${channel.channelId}`;
}

function ChannelList({
  channels,
  selected,
  onSelect,
}: {
  channels: ChannelJson[];
  selected: string | null;
  onSelect: (channelId: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {channels.map((channel) => (
        <li key={channel.channelId}>
          <button
            type="button"
            aria-current={channel.channelId === selected ? "page" : undefined}
            className={cn(
              "hover:bg-muted/60 flex w-full flex-col items-start gap-1 rounded-lg px-3 py-2 text-left",
              channel.channelId === selected && "bg-muted"
            )}
            onClick={() => onSelect(channel.channelId)}
          >
            <span className="w-full truncate text-sm font-medium">
              {channelLabel(channel)}
            </span>
            {channel.title ? (
              <span className="text-muted-foreground w-full truncate text-xs">
                {channel.title}
              </span>
            ) : null}
            <StatusBadge status={channel.status} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function ChannelEditor({
  channel,
  canManage,
}: {
  channel: ChannelJson;
  canManage: boolean;
}) {
  const pageApi = usePageApi(
    `/api/dashboard/channels/${encodeURIComponent(channel.channelId)}`
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{channelLabel(channel)}</CardTitle>
        <CardDescription>
          Members see the published version; editors work on the draft.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PageEditor pageApi={pageApi} readOnly={!canManage} />
      </CardContent>
    </Card>
  );
}

function ChannelPages({
  channelId,
  onSelect,
  canManage,
}: {
  channelId: string | null;
  onSelect: (channelId: string | null) => void;
  canManage: boolean;
}) {
  const channels = useChannels();

  if (channels.isPending) return <Skeleton className="h-64 w-full" />;
  if (channels.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {channels.error.message}
      </p>
    );
  }
  if (channels.data.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No channels yet</CardTitle>
          <CardDescription>
            Add the app to your community as a channel. It shows up here once
            Planeward sends <code>app.channel_added</code>, or after someone
            opens it.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const selected =
    channels.data.find((channel) => channel.channelId === channelId) ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Card className="self-start">
        <CardHeader>
          <CardTitle>Channels</CardTitle>
        </CardHeader>
        <CardContent>
          <ChannelList
            channels={channels.data}
            selected={selected?.channelId ?? null}
            onSelect={onSelect}
          />
        </CardContent>
      </Card>
      {selected ? (
        <ChannelEditor
          key={selected.channelId}
          channel={selected}
          canManage={canManage}
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Pick a channel</CardTitle>
            <CardDescription>
              Choose a channel to {canManage ? "edit" : "read"} its page.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}

function DashboardContent({
  channelId,
  onSelect,
}: {
  channelId: string | null;
  onSelect: (channelId: string | null) => void;
}) {
  // UI gate only; every dashboard API route also requires role "admin", and
  // writes the dashboard permission `content.manage`.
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
        <h1 className="text-2xl font-semibold tracking-tight">Content</h1>
        <p className="text-muted-foreground text-sm">
          One page per channel: draft it, publish it, and restore older
          versions.
        </p>
      </header>
      <ChannelPages
        channelId={channelId}
        onSelect={onSelect}
        canManage={can(claims, "content.manage")}
      />
      <DashboardSetupCards />
    </>
  );
}

export function DashboardView({
  channelId,
  onSelect,
}: {
  channelId: string | null;
  onSelect: (channelId: string | null) => void;
}) {
  return (
    <main className="flex flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <DashboardContent channelId={channelId} onSelect={onSelect} />
      </FrameGate>
    </main>
  );
}
