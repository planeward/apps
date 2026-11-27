import { useState } from "react";

import { ExternalLinkIcon, GlobeIcon, PencilIcon } from "lucide-react";

import { Button, buttonVariants } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";

import { useEmbed } from "@/lib/queries";
import type { EmbedViewJson } from "@/lib/types";

import { AccessCodePanel } from "./access-code-panel";
import { EmbedConfigForm } from "./embed-config-form";
import { EmbedFrame } from "./embed-frame";
import { FrameGate } from "./frame-gate";
import { PoolBanner } from "./pool-banner";

const LAUNCH_HELPER =
  "Copy your code, then paste it into the tool when it asks.";

function OpenLink({
  url,
  variant,
}: {
  url: string;
  variant: "link" | "default";
}) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({
        variant: variant === "link" ? "outline" : "default",
        size: variant === "link" ? "sm" : "default",
      })}
    >
      {variant === "link" ? "Open in new tab" : "Open"}
      <ExternalLinkIcon data-icon="inline-end" />
    </a>
  );
}

function EditButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick}>
      <PencilIcon />
      Edit
    </Button>
  );
}

function EmbedMode({
  view,
  onEdit,
}: {
  view: EmbedViewJson & { config: NonNullable<EmbedViewJson["config"]> };
  onEdit: (() => void) | null;
}) {
  const { config } = view;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate text-lg font-semibold">{config.title}</h1>
          {config.description ? (
            <p className="text-muted-foreground truncate text-sm">
              {config.description}
            </p>
          ) : null}
        </div>
        {onEdit ? <EditButton onClick={onEdit} /> : null}
        {/* Always shown: the frame may not load, and some sites only work in a tab. */}
        <OpenLink url={config.url} variant="link" />
      </header>
      <PoolBanner pool={view.pool} />
      {config.codesEnabled ? (
        <div className="max-w-md">
          <AccessCodePanel
            state={view.code.state}
            value={view.code.value}
            helper={LAUNCH_HELPER}
          />
        </div>
      ) : null}
      <EmbedFrame
        url={config.url}
        title={config.title}
        className="min-h-[480px] flex-1"
      />
    </div>
  );
}

function LaunchMode({
  view,
  onEdit,
}: {
  view: EmbedViewJson & { config: NonNullable<EmbedViewJson["config"]> };
  onEdit: (() => void) | null;
}) {
  const { config } = view;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 py-6">
      <PoolBanner pool={view.pool} />
      <Card>
        <CardHeader className="flex flex-row items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <CardTitle className="text-xl">{config.title}</CardTitle>
            {config.description ? (
              <CardDescription>{config.description}</CardDescription>
            ) : null}
          </div>
          {onEdit ? <EditButton onClick={onEdit} /> : null}
        </CardHeader>
        {config.codesEnabled ? (
          <CardContent>
            <AccessCodePanel
              state={view.code.state}
              value={view.code.value}
              helper={LAUNCH_HELPER}
            />
          </CardContent>
        ) : null}
        <CardFooter>
          <OpenLink url={config.url} variant="default" />
        </CardFooter>
      </Card>
    </div>
  );
}

function ExperienceContent() {
  const query = useEmbed();
  const [editing, setEditing] = useState(false);

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {query.error.message}
      </p>
    );
  }

  const view = query.data;
  const onEdit = view.canConfigure ? () => setEditing(true) : null;

  if (editing && view.canConfigure) {
    return (
      <Card className="mx-auto w-full max-w-2xl">
        <CardHeader>
          <CardTitle>Set up this channel</CardTitle>
          <CardDescription>
            Pick the site members see here. Staff can also manage it, and the
            channel’s access codes, from the dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EmbedConfigForm
            target={{ kind: "experience" }}
            initial={view.config}
            onDone={() => setEditing(false)}
          />
        </CardContent>
      </Card>
    );
  }

  if (!view.config) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <GlobeIcon />
          </EmptyMedia>
          <EmptyTitle>Nothing here yet</EmptyTitle>
          <EmptyDescription>
            {view.canConfigure
              ? "Pick the site this channel shows."
              : "Staff haven't picked a site for this channel yet."}
          </EmptyDescription>
        </EmptyHeader>
        {onEdit ? (
          <EmptyContent>
            <Button onClick={onEdit}>Set up</Button>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  const configured = { ...view, config: view.config };
  return configured.config.mode === "embed" ? (
    <EmbedMode view={configured} onEdit={onEdit} />
  ) : (
    <LaunchMode view={configured} onEdit={onEdit} />
  );
}

export function ExperienceView() {
  return (
    <main className="flex min-h-dvh flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <ExperienceContent />
      </FrameGate>
    </main>
  );
}
