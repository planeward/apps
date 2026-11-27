import { useState } from "react";

import { ArrowLeftIcon, HistoryIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Skeleton } from "@repo/ui/components/skeleton";
import { cn } from "@repo/ui/lib/utils";

import { formatDateTime, formatRelativeTime } from "@/lib/time";
import { useRevision, useRevisions, type PageApi } from "@/lib/use-page-api";

import { PageReader } from "./page-reader";

function RevisionPreview({
  pageApi,
  revisionId,
}: {
  pageApi: PageApi;
  revisionId: string;
}) {
  const query = useRevision(pageApi, revisionId);
  if (query.isPending) return <Skeleton className="h-64 w-full" />;
  if (query.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {query.error.message}
      </p>
    );
  }
  const revision = query.data;
  return (
    <PageReader
      key={revision.id}
      title={revision.title}
      content={revision.content}
      images={revision.images}
      updatedAt={revision.publishedAt}
      updatedByName={revision.publishedByName}
    />
  );
}

/**
 * The page's published versions, newest first. Pick one to preview it, then
 * "Restore to draft" copies it into the draft; it isn't published until the
 * editor publishes.
 */
export function HistoryDialog({
  pageApi,
  open,
  onOpenChange,
  canRestore,
  onRestore,
}: {
  pageApi: PageApi;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canRestore: boolean;
  /** Restore a revision into the draft; resolves once the editor reloaded. */
  onRestore: (revisionId: string) => Promise<void>;
}) {
  const revisions = useRevisions(pageApi, open);
  const [selected, setSelected] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const selectedRevision = revisions.data?.find((r) => r.id === selected);

  async function restore(revisionId: string) {
    setRestoring(true);
    try {
      await onRestore(revisionId);
      toast.success("Restored to the draft. Publish to make it live.");
      setSelected(null);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setRestoring(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setSelected(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-2xl md:max-w-2xl lg:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HistoryIcon className="size-4" />
            {selectedRevision
              ? `Version ${selectedRevision.number}`
              : "History"}
          </DialogTitle>
          <DialogDescription>
            {selectedRevision
              ? `Published ${formatDateTime(selectedRevision.publishedAt)} by ${selectedRevision.publishedByName}.`
              : "Every publish is kept as a version, up to the newest 50."}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {selected ? (
            <RevisionPreview pageApi={pageApi} revisionId={selected} />
          ) : revisions.isPending ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : revisions.isError ? (
            <p role="alert" className="text-destructive text-sm">
              {revisions.error.message}
            </p>
          ) : revisions.data.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Nothing has been published yet.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {revisions.data.map((revision) => (
                <li key={revision.id}>
                  <button
                    type="button"
                    className={cn(
                      "hover:bg-muted/50 flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left"
                    )}
                    onClick={() => setSelected(revision.id)}
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">
                        {revision.title}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        Version {revision.number} ·{" "}
                        <time
                          dateTime={revision.publishedAt}
                          title={formatDateTime(revision.publishedAt)}
                        >
                          {formatRelativeTime(revision.publishedAt)}
                        </time>{" "}
                        by {revision.publishedByName}
                        {revision.restoredFromNumber
                          ? ` · restored from version ${revision.restoredFromNumber}`
                          : null}
                      </span>
                    </span>
                    {revision.current ? (
                      <Badge variant="green">Live</Badge>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {selected ? (
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelected(null)}>
              <ArrowLeftIcon />
              All versions
            </Button>
            {canRestore ? (
              <Button
                isPending={restoring}
                onClick={() => void restore(selected)}
              >
                Restore to draft
              </Button>
            ) : null}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
