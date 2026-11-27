import { useState } from "react";

import { ArrowLeftIcon, FileTextIcon, PencilIcon } from "lucide-react";

import { can } from "@repo/planeward/client";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Skeleton } from "@repo/ui/components/skeleton";

import { usePage, usePageApi } from "@/lib/use-page-api";
import { useViewerClaims } from "@/lib/use-viewer-claims";

import { FrameGate } from "./frame-gate";
import { PageEditor } from "./page/page-editor";
import { PageReader } from "./page/page-reader";

function ChannelPage() {
  // Community permissions from the token decide what to show; the API
  // enforces them.
  const canEdit = can(useViewerClaims(), "content.edit");
  const pageApi = usePageApi("/api/page");
  const page = usePage(pageApi);
  const [editing, setEditing] = useState(false);

  if (editing && canEdit) {
    return (
      <PageEditor
        pageApi={pageApi}
        toolbarStart={
          <Button variant="ghost" onClick={() => setEditing(false)}>
            <ArrowLeftIcon />
            Done
          </Button>
        }
      />
    );
  }

  if (page.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (page.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {page.error.message}
      </p>
    );
  }

  const { published, status } = page.data;
  const unpublished = status === "changes" || status === "draft-only";
  const editButton = canEdit ? (
    <>
      {unpublished ? (
        <Badge variant="blue">Draft has unpublished changes</Badge>
      ) : null}
      <Button variant="outline" onClick={() => setEditing(true)}>
        <PencilIcon />
        Edit page
      </Button>
    </>
  ) : null;

  if (!published) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileTextIcon />
          </EmptyMedia>
          <EmptyTitle>Nothing here yet</EmptyTitle>
          <EmptyDescription>
            {canEdit
              ? "Write this channel’s page, then publish it for members."
              : "This channel’s page hasn’t been published yet."}
          </EmptyDescription>
        </EmptyHeader>
        {editButton ? (
          <EmptyContent className="flex-row flex-wrap justify-center">
            {editButton}
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  return (
    <PageReader
      key={published.revisionId}
      title={published.title}
      content={published.content}
      images={published.images}
      updatedAt={published.publishedAt}
      updatedByName={published.publishedByName}
      actions={editButton}
    />
  );
}

/** The member experience: the channel's page, and its editor for editors. */
export function ExperienceView() {
  return (
    <main className="flex flex-col gap-4 p-4 sm:p-6">
      <FrameGate>
        <ChannelPage />
      </FrameGate>
    </main>
  );
}
