import { useState } from "react";

import { GlobeIcon } from "lucide-react";

import { can } from "@repo/planeward/client";
import { Badge } from "@repo/ui/components/badge";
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

import { useDashboard } from "@/lib/queries";
import type { ChannelSummaryJson } from "@/lib/types";
import { useViewerClaims } from "@/lib/use-viewer-claims";

import { CodePoolCard } from "./code-pool-card";
import { ConfigCard } from "./config-card";
import { DashboardSetupCards } from "./dashboard-overview";
import { VerdictBadge } from "./framability-verdict";
import { FrameGate } from "./frame-gate";

function channelLabel(channel: ChannelSummaryJson): string {
  return channel.name ? `#${channel.name}` : `Channel ${channel.channelId}`;
}

function PermissionNote({
  title,
  permission,
}: {
  title: string;
  permission: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          You need the “{permission}” permission. Ask a workspace owner to turn
          it on for your role.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}

function ChannelPicker({
  channels,
  value,
  onChange,
}: {
  channels: ChannelSummaryJson[];
  value: string;
  onChange: (channelId: string) => void;
}) {
  const selected = channels.find((channel) => channel.channelId === value);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Label htmlFor="channel-picker">Channel</Label>
      <select
        id="channel-picker"
        className="border-input bg-background h-8 rounded-lg border px-2 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {channels.map((channel) => (
          <option key={channel.channelId} value={channel.channelId}>
            {channelLabel(channel)}
            {channel.config ? ` · ${channel.config.title}` : " · not set up"}
          </option>
        ))}
      </select>
      {selected?.config ? (
        <>
          <Badge variant="outline">
            {selected.config.mode === "embed" ? "Embed" : "Launch card"}
          </Badge>
          {selected.config.verdict ? (
            <VerdictBadge verdict={selected.config.verdict} />
          ) : null}
          {selected.pool && selected.pool.level !== "ok" ? (
            <Badge variant={selected.pool.level === "empty" ? "red" : "yellow"}>
              {selected.pool.level === "empty" ? "No codes left" : "Codes low"}
            </Badge>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function DashboardContent() {
  // UI gate only; every dashboard API route also requires role "admin", and
  // the config and code routes their dashboard permission.
  const claims = useViewerClaims();
  const query = useDashboard();
  const [picked, setPicked] = useState<string | null>(null);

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

  const header = (
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold tracking-tight">Website Embed</h1>
      <p className="text-muted-foreground text-sm">
        Show a site in each app channel, and hand out access codes for it.
      </p>
    </header>
  );

  if (query.isPending) {
    return (
      <>
        {header}
        <Skeleton className="h-64 w-full" />
      </>
    );
  }
  if (query.isError) {
    return (
      <>
        {header}
        <p role="alert" className="text-destructive text-sm">
          {query.error.message}
        </p>
      </>
    );
  }

  const { channels } = query.data;
  const channel =
    channels.find((entry) => entry.channelId === picked) ?? channels[0];

  return (
    <>
      {header}
      {channel ? (
        <>
          <ChannelPicker
            channels={channels}
            value={channel.channelId}
            onChange={setPicked}
          />
          {can(claims, "embeds.manage") ? (
            <ConfigCard channelId={channel.channelId} />
          ) : (
            <PermissionNote title="Site" permission="Manage embedded sites" />
          )}
          {can(claims, "codes.manage") ? (
            <CodePoolCard key={channel.channelId} channel={channel} />
          ) : (
            <PermissionNote
              title="Access codes"
              permission="Manage access codes"
            />
          )}
        </>
      ) : (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <GlobeIcon />
            </EmptyMedia>
            <EmptyTitle>No channels yet</EmptyTitle>
            <EmptyDescription>
              In Community › Apps, open the ⋯ menu on Website Embed and select
              Add as channel. The channel shows up here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      <DashboardSetupCards data={query.data} />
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
