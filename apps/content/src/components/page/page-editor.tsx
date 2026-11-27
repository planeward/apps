import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  AlertCircleIcon,
  CheckIcon,
  EyeIcon,
  HistoryIcon,
  PencilIcon,
  RotateCcwIcon,
} from "lucide-react";
import { toast } from "sonner";

import type { RichContent } from "@repo/rich-text/content";
import { IMAGE_ACCEPT } from "@repo/rich-text/images";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { ImageProvider } from "@repo/ui/components/editor/image-node";
import {
  emptyRichContentValue,
  RichContentEditor,
  type Value,
} from "@repo/ui/components/editor/rich-content-editor";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Skeleton } from "@repo/ui/components/skeleton";

import { MAX_TITLE_LENGTH } from "@/lib/page-input";
import type { PageStatus } from "@/lib/page-model";
import type { ConflictJson, DraftJson, PageImages } from "@/lib/types";
import { ApiError, useDraft, type PageApi } from "@/lib/use-page-api";

import { HistoryDialog } from "./history-dialog";
import { PageReader } from "./page-reader";
import { StatusBadge } from "./status-badge";

/** Autosave this long after the last keystroke. */
const AUTOSAVE_MS = 1500;

type SaveState = "saved" | "saving" | "unsaved" | "error";

/** Editor-only keys the server drops: block ids, and an image's link. */
function isUnsavedKey(node: object, key: string): boolean {
  return key === "id" || (key === "url" && "uploadId" in node);
}

/**
 * The content as the server would store it, for change detection: sorted
 * keys (Postgres `jsonb` and Plate order them differently) and none of the
 * keys Plate adds on focus (block `id`s). Otherwise opening the editor would
 * look like an edit and autosave.
 */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, node: unknown) =>
    node && typeof node === "object" && !Array.isArray(node)
      ? Object.fromEntries(
          Object.entries(node)
            .filter(([key]) => !isUnsavedKey(node, key))
            .sort(([a], [b]) => (a < b ? -1 : 1))
        )
      : node
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function SaveIndicator({
  state,
  error,
}: {
  state: SaveState;
  error: string | null;
}) {
  if (state === "saving") {
    return <span className="text-muted-foreground text-sm">Saving…</span>;
  }
  if (state === "saved") {
    return (
      <span className="text-muted-foreground flex items-center gap-1 text-sm">
        <CheckIcon className="size-3.5" />
        Saved
      </span>
    );
  }
  if (state === "error") {
    return (
      <span
        role="alert"
        className="text-destructive flex items-center gap-1 text-sm"
        title={error ?? undefined}
      >
        <AlertCircleIcon className="size-3.5" />
        {error ?? "Couldn't save"}
      </span>
    );
  }
  return <span className="text-muted-foreground text-sm">Unsaved</span>;
}

function ConflictBanner({
  conflict,
  onReload,
}: {
  conflict: Omit<ConflictJson, "error">;
  onReload: () => void;
}) {
  return (
    <div
      role="alert"
      className="border-destructive/40 bg-destructive/5 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
    >
      <p>
        {conflict.updatedByName
          ? `${conflict.updatedByName} changed this page`
          : "Someone else changed this page"}{" "}
        since you opened it, so your latest edits weren’t saved. Reload to
        continue from their version.
      </p>
      <Button size="sm" variant="outline" onClick={onReload}>
        <RotateCcwIcon />
        Reload
      </Button>
    </div>
  );
}

/** The draft editor once the draft is loaded; remounted on every reload. */
function DraftEditor({
  pageApi,
  draft,
  onReload,
  toolbarStart,
}: {
  pageApi: PageApi;
  draft: DraftJson;
  /** Refetch the draft and remount with it. */
  onReload: () => Promise<void>;
  toolbarStart?: ReactNode;
}) {
  const [title, setTitle] = useState(draft.title);
  const [content, setContent] = useState<Value>(
    () => (draft.content as Value | null) ?? emptyRichContentValue()
  );
  const [images, setImages] = useState<PageImages>(draft.images);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Omit<ConflictJson, "error"> | null>(
    null
  );
  const [pageStatus, setPageStatus] = useState<PageStatus>(draft.status);
  const [preview, setPreview] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [busy, setBusy] = useState<"publish" | "discard" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [restoredFrom, setRestoredFrom] = useState(draft.restoredFrom);

  // The save loop reads these, not render state, so it never sends stale data.
  const titleRef = useRef(title);
  const contentRef = useRef(content);
  const contentJsonRef = useRef(canonicalJson(content));
  const versionRef = useRef(draft.version);
  const editsRef = useRef(0);
  const savedEditsRef = useRef(0);
  const conflictRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);

  const isDirty = () => editsRef.current !== savedEditsRef.current;

  const save = useCallback(async (): Promise<void> => {
    if (inFlightRef.current) await inFlightRef.current;
    if (conflictRef.current || !isDirty()) return;
    const edits = editsRef.current;
    setSaveState("saving");
    const run = pageApi
      .saveDraft({
        title: titleRef.current.trim(),
        content: contentRef.current,
        baseVersion: versionRef.current,
      })
      .then((result) => {
        versionRef.current = result.version;
        savedEditsRef.current = edits;
        setSaveError(null);
        setPageStatus((status) =>
          status === "published" || status === "changes"
            ? "changes"
            : "draft-only"
        );
        setDirty(isDirty());
        setSaveState(isDirty() ? "unsaved" : "saved");
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.conflict) {
          conflictRef.current = true;
          setConflict({
            currentVersion: error.conflict.currentVersion,
            updatedByName: error.conflict.updatedByName,
          });
          setSaveState("unsaved");
        } else {
          setSaveError(errorMessage(error));
          setSaveState("error");
        }
      })
      .finally(() => {
        inFlightRef.current = null;
      });
    inFlightRef.current = run;
    await run;
    // Typing during the save: save again after the usual pause.
    if (isDirty() && !conflictRef.current && timerRef.current === null) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void save();
      }, AUTOSAVE_MS);
    }
  }, [pageApi]);

  const scheduleSave = useCallback(() => {
    editsRef.current += 1;
    setDirty(true);
    setSaveState("unsaved");
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void save();
    }, AUTOSAVE_MS);
  }, [save]);

  /** Save now; true when the server has every edit. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    await save();
    return !conflictRef.current && !isDirty();
  }, [save]);

  // Leaving with unsaved edits (another channel, Done): save them anyway.
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      if (isDirty() && !conflictRef.current) void save();
    },
    [save]
  );

  const upload = useCallback(
    async (file: File) => {
      const image = await pageApi.upload(file);
      const { url } = image;
      if (url) setImages((current) => ({ ...current, [image.id]: url }));
      return image;
    },
    [pageApi]
  );
  const resolveUrl = useCallback((id: string) => images[id], [images]);

  function onContentChange(next: Value) {
    if (next === contentRef.current) return; // a selection change
    contentRef.current = next;
    setContent(next);
    const json = canonicalJson(next);
    if (json === contentJsonRef.current) return;
    contentJsonRef.current = json;
    scheduleSave();
  }

  async function publish() {
    setBusy("publish");
    try {
      if (!(await flush())) {
        toast.error("Save the draft before publishing.");
        return;
      }
      const result = await pageApi.publish(versionRef.current);
      setPageStatus("published");
      setRestoredFrom(null);
      toast.success(`Published version ${result.number}.`);
      await pageApi.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.conflict) {
        conflictRef.current = true;
        setConflict(error.conflict);
      } else {
        toast.error(errorMessage(error));
      }
    } finally {
      setBusy(null);
    }
  }

  async function discard() {
    setBusy("discard");
    try {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      if (inFlightRef.current) await inFlightRef.current;
      await pageApi.discard(versionRef.current);
      // Nothing is left to save; don't let unmounting save the old edits.
      savedEditsRef.current = editsRef.current;
      setDiscardOpen(false);
      toast.success("Draft discarded.");
      await pageApi.refresh();
      await onReload();
    } catch (error) {
      if (error instanceof ApiError && error.conflict) {
        conflictRef.current = true;
        setConflict(error.conflict);
        setDiscardOpen(false);
      } else {
        toast.error(errorMessage(error));
      }
    } finally {
      setBusy(null);
    }
  }

  async function restore(revisionId: string) {
    if (!(await flush())) {
      throw new Error("Save the draft before restoring a version.");
    }
    try {
      await pageApi.restore(revisionId, versionRef.current);
    } catch (error) {
      if (error instanceof ApiError && error.conflict) {
        conflictRef.current = true;
        setConflict(error.conflict);
      }
      throw error;
    }
    await pageApi.refresh();
    await onReload();
  }

  const hasChanges =
    dirty || pageStatus === "draft-only" || pageStatus === "changes";
  const canPublish = !conflict && hasChanges && title.trim().length > 0;
  const canDiscard = !conflict && hasChanges;
  const shownStatus =
    dirty && pageStatus === "published" ? "changes" : pageStatus;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {toolbarStart}
          <StatusBadge status={shownStatus} />
          <SaveIndicator state={saveState} error={saveError} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setPreview((on) => !on)}>
            {preview ? <PencilIcon /> : <EyeIcon />}
            {preview ? "Edit" : "Preview"}
          </Button>
          <Button variant="outline" onClick={() => setHistoryOpen(true)}>
            <HistoryIcon />
            History
          </Button>
          <Button
            variant="outline"
            disabled={!canDiscard || busy !== null}
            onClick={() => setDiscardOpen(true)}
          >
            Discard
          </Button>
          <Button
            disabled={!canPublish || busy === "discard"}
            isPending={busy === "publish"}
            onClick={() => void publish()}
          >
            Publish
          </Button>
        </div>
      </div>

      {conflict ? (
        <ConflictBanner conflict={conflict} onReload={() => void onReload()} />
      ) : null}

      {restoredFrom ? (
        <p className="text-muted-foreground text-sm">
          Restored from version {restoredFrom}. Publish to make it live.
        </p>
      ) : null}

      {preview ? (
        <div className="rounded-lg border p-4 sm:p-6">
          <PageReader
            title={title.trim()}
            content={content as RichContent}
            images={images}
            updatedAt={null}
            updatedByName={null}
          />
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <Label htmlFor="page-title">Title</Label>
            <Input
              id="page-title"
              value={title}
              maxLength={MAX_TITLE_LENGTH}
              placeholder="Page title"
              onChange={(event) => {
                setTitle(event.target.value);
                titleRef.current = event.target.value;
                scheduleSave();
              }}
            />
          </div>
          <ImageProvider
            resolveUrl={resolveUrl}
            upload={upload}
            accept={IMAGE_ACCEPT}
          >
            <RichContentEditor
              value={content}
              onChange={onContentChange}
              kit="document"
              className="min-h-[24rem] md:min-h-[28rem]"
              contentClassName="min-h-[22rem] text-base leading-7 md:min-h-[26rem]"
              placeholder="Write the page… Paste or drop images to add them."
              ariaLabel="Page content"
            />
          </ImageProvider>
        </>
      )}

      <HistoryDialog
        pageApi={pageApi}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        canRestore={!conflict}
        onRestore={restore}
      />

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard the draft?</AlertDialogTitle>
            <AlertDialogDescription>
              {pageStatus === "draft-only" || pageStatus === "empty"
                ? "The page hasn’t been published, so the draft will be emptied."
                : "The draft goes back to the published version. Unpublished changes are lost."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy === "discard"}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              isPending={busy === "discard"}
              onClick={(event) => {
                event.preventDefault();
                void discard();
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** The draft, read-only, for staff without `content.manage`. */
function DraftViewer({
  pageApi,
  draft,
  toolbarStart,
}: {
  pageApi: PageApi;
  draft: DraftJson;
  toolbarStart?: ReactNode;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {toolbarStart}
          <StatusBadge status={draft.status} />
        </div>
        <Button variant="outline" onClick={() => setHistoryOpen(true)}>
          <HistoryIcon />
          History
        </Button>
      </div>
      <p className="text-muted-foreground text-sm">
        You can read this page’s draft and history. Editing needs the “Edit
        channel pages” permission.
      </p>
      <div className="rounded-lg border p-4 sm:p-6">
        {draft.content ? (
          <PageReader
            title={draft.title}
            content={draft.content}
            images={draft.images}
            updatedAt={draft.updatedAt}
            updatedByName={draft.updatedByName}
          />
        ) : (
          <p className="text-muted-foreground text-sm">Nothing written yet.</p>
        )}
      </div>
      <HistoryDialog
        pageApi={pageApi}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        canRestore={false}
        onRestore={async () => {}}
      />
    </div>
  );
}

/**
 * A channel page's draft: title, content with image uploads, autosave with
 * conflict detection, Publish, Discard, Preview and History. `readOnly`
 * shows the draft and history without editing.
 */
export function PageEditor({
  pageApi,
  readOnly = false,
  toolbarStart,
}: {
  pageApi: PageApi;
  readOnly?: boolean;
  /** Shown first in the toolbar, e.g. a "Done" button. */
  toolbarStart?: ReactNode;
}) {
  const draft = useDraft(pageApi);
  const [generation, setGeneration] = useState(0);
  const { refetch } = draft;

  const reload = useCallback(async () => {
    await refetch();
    setGeneration((value) => value + 1);
  }, [refetch]);

  if (draft.isPending) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  if (draft.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {draft.error.message}
      </p>
    );
  }
  if (readOnly) {
    return (
      <DraftViewer
        pageApi={pageApi}
        draft={draft.data}
        toolbarStart={toolbarStart}
      />
    );
  }
  return (
    <DraftEditor
      key={generation}
      pageApi={pageApi}
      draft={draft.data}
      onReload={reload}
      toolbarStart={toolbarStart}
    />
  );
}
