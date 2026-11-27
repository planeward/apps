import { useEffect, useId, useMemo, useState } from "react";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  FolderPlusIcon,
  GripVerticalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";

import { formatTimestamp } from "@/lib/duration";
import { toFlatList } from "@/lib/ordering";
import type { EditorData, VideoJson } from "@/lib/types";

import { ConfirmDeleteDialog } from "./confirm-delete-dialog";

type Write = (method: string, path: string, body?: unknown) => Promise<unknown>;

/** A row of the editor list. New sections have no server id yet. */
type Row =
  | { key: string; kind: "section"; id: string | null; title: string }
  | { key: string; kind: "video"; video: VideoJson };

function rowsFrom(data: EditorData): Row[] {
  const sections = new Map(data.sections.map((s) => [s.id, s]));
  const videos = new Map(data.videos.map((v) => [v.id, v]));
  return toFlatList(data.sections, data.videos).map((item): Row =>
    item.kind === "section"
      ? {
          key: `section:${item.id}`,
          kind: "section",
          id: item.id,
          title: sections.get(item.id)!.title,
        }
      : { key: `video:${item.id}`, kind: "video", video: videos.get(item.id)! }
  );
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Videos and section headings as one list: drag to reorder, and a heading
 * holds the videos below it. Each change saves the whole order.
 */
export function SeriesListEditor({
  data,
  readOnly,
  write,
}: {
  data: EditorData;
  readOnly: boolean;
  write: Write;
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFrom(data));
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<VideoJson | null>(null);
  const [deleting, setDeleting] = useState<VideoJson | null>(null);

  useEffect(() => setRows(rowsFrom(data)), [data]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  const keys = useMemo(() => rows.map((row) => row.key), [rows]);

  async function save(next: Row[]) {
    const previous = rows;
    setRows(next);
    setSaving(true);
    try {
      await write("POST", "/reorder", {
        items: next.map((row) =>
          row.kind === "section"
            ? {
                kind: "section",
                ...(row.id ? { id: row.id } : {}),
                title: row.title,
              }
            : { kind: "video", id: row.video.id }
        ),
      });
    } catch (error) {
      setRows(previous);
      toast.error(message(error));
    } finally {
      setSaving(false);
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = keys.indexOf(String(active.id));
    const to = keys.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    void save(arrayMove(rows, from, to));
  }

  function addSection() {
    const count = rows.filter((row) => row.kind === "section").length;
    void save([
      ...rows,
      {
        key: `new-section:${crypto.randomUUID()}`,
        kind: "section",
        id: null,
        title: `Part ${count + 1}`,
      },
    ]);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1.5">
          <CardTitle>Videos</CardTitle>
          <CardDescription>
            {readOnly
              ? `${data.videos.length} videos in playback order.`
              : "Drag to reorder. Videos below a section heading belong to that section."}
          </CardDescription>
        </div>
        {readOnly ? null : (
          <Button
            variant="outline"
            size="sm"
            onClick={addSection}
            disabled={saving}
          >
            <FolderPlusIcon aria-hidden />
            Add section
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No videos yet. Paste some links above.
          </p>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={onDragEnd}
          >
            <SortableContext
              items={keys}
              strategy={verticalListSortingStrategy}
            >
              <ul className="flex flex-col gap-1" aria-busy={saving}>
                {rows.map((row) => (
                  <SortableRow
                    key={row.key}
                    row={row}
                    readOnly={readOnly || saving}
                    onRename={(title) =>
                      save(
                        rows.map((r) =>
                          r.key === row.key && r.kind === "section"
                            ? { ...r, title }
                            : r
                        )
                      )
                    }
                    onRemoveSection={() =>
                      save(rows.filter((r) => r.key !== row.key))
                    }
                    onEdit={setEditing}
                    onDelete={setDeleting}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </CardContent>
      {editing ? (
        <EditVideoDialog
          video={editing}
          onClose={() => setEditing(null)}
          onSave={async (patch) => {
            await write("PATCH", `/videos/${editing.id}`, patch);
            toast.success("Video saved");
          }}
        />
      ) : null}
      <ConfirmDeleteDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title="Remove this video?"
        description={`“${deleting?.title ?? ""}” leaves the series, and everyone’s progress on it is deleted.`}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (deleting) await write("DELETE", `/videos/${deleting.id}`);
        }}
      />
    </Card>
  );
}

function SortableRow({
  row,
  readOnly,
  onRename,
  onRemoveSection,
  onEdit,
  onDelete,
}: {
  row: Row;
  readOnly: boolean;
  onRename: (title: string) => void;
  onRemoveSection: () => void;
  onEdit: (video: VideoJson) => void;
  onDelete: (video: VideoJson) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.key, disabled: readOnly });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handle = readOnly ? null : (
    <button
      type="button"
      className="text-muted-foreground hover:text-foreground cursor-grab touch-none rounded p-1 active:cursor-grabbing"
      aria-label={`Move ${row.kind === "section" ? row.title : row.video.title}`}
      {...attributes}
      {...listeners}
    >
      <GripVerticalIcon className="size-4" aria-hidden />
    </button>
  );

  if (row.kind === "section") {
    return (
      <li
        ref={setNodeRef}
        style={style}
        className={`bg-muted/60 mt-3 flex items-center gap-2 rounded-lg px-2 py-1.5 first:mt-0 ${isDragging ? "z-10 shadow-md" : ""}`}
      >
        {handle}
        <SectionTitle
          title={row.title}
          readOnly={readOnly}
          onRename={onRename}
        />
        {readOnly ? null : (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove section ${row.title}`}
            onClick={onRemoveSection}
          >
            <Trash2Icon aria-hidden />
          </Button>
        )}
      </li>
    );
  }

  const { video } = row;
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`bg-background flex items-center gap-2 rounded-lg border px-2 py-1.5 ${isDragging ? "z-10 shadow-md" : ""}`}
    >
      {handle}
      <img
        src={video.thumbnailUrl}
        alt=""
        loading="lazy"
        className="aspect-video w-20 shrink-0 rounded object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{video.title}</span>
        <span className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
          {video.durationSeconds
            ? formatTimestamp(video.durationSeconds)
            : null}
          {video.notes ? <span className="truncate">{video.notes}</span> : null}
          {video.removedFromPlaylistAt ? (
            <Badge variant="destructive">Removed from playlist</Badge>
          ) : null}
        </span>
      </div>
      {readOnly ? null : (
        <div className="flex shrink-0 gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit ${video.title}`}
            onClick={() => onEdit(video)}
          >
            <PencilIcon aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${video.title}`}
            onClick={() => onDelete(video)}
          >
            <Trash2Icon aria-hidden />
          </Button>
        </div>
      )}
    </li>
  );
}

function SectionTitle({
  title,
  readOnly,
  onRename,
}: {
  title: string;
  readOnly: boolean;
  onRename: (title: string) => void;
}) {
  const [value, setValue] = useState(title);
  useEffect(() => setValue(title), [title]);
  if (readOnly) {
    return <span className="flex-1 text-sm font-semibold">{title}</span>;
  }
  const commit = () => {
    const next = value.trim();
    if (next && next !== title) onRename(next);
    else setValue(title);
  };
  return (
    <Input
      aria-label="Section title"
      value={value}
      maxLength={120}
      className="h-7 flex-1 border-transparent bg-transparent font-semibold shadow-none"
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setValue(title);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function EditVideoDialog({
  video,
  onClose,
  onSave,
}: {
  video: VideoJson;
  onClose: () => void;
  onSave: (patch: { title: string; notes: string }) => Promise<void>;
}) {
  const id = useId();
  const [title, setTitle] = useState(video.title);
  const [notes, setNotes] = useState(video.notes);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit video</DialogTitle>
          <DialogDescription>
            Members see the title and notes under the player.
          </DialogDescription>
        </DialogHeader>
        <form
          id={id}
          className="flex flex-col gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setPending(true);
            setError(null);
            try {
              await onSave({ title, notes });
              onClose();
            } catch (cause) {
              setError(message(cause));
            } finally {
              setPending(false);
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-title`}>Title</Label>
            <Input
              id={`${id}-title`}
              value={title}
              maxLength={200}
              required
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-notes`} optional>
              Notes
            </Label>
            <Textarea
              id={`${id}-notes`}
              value={notes}
              maxLength={2000}
              rows={4}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={id} isPending={pending}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
