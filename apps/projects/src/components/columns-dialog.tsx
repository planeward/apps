import { useId, useState } from "react";

import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import { sortStatuses } from "@/lib/board-state";
import { COLOR_LABEL, STATUS_TYPE_LABEL } from "@/lib/display";
import {
  errorMessage,
  useCreateStatus,
  useDeleteStatus,
  useReorderStatuses,
  useUpdateStatus,
} from "@/lib/queries";
import {
  MAX_STATUSES_PER_PROJECT,
  PROJECT_COLORS,
  STATUS_TYPES,
  statusNameSchema,
  type ProjectColor,
  type StatusTypeValue,
  type UpdateStatusInput,
} from "@/lib/task-input";
import type { StatusJson, TaskJson } from "@/lib/types";

import { ColorDot, NativeSelect, StatusTypeIcon } from "./bits";

const toastError = (error: unknown) => toast.error(errorMessage(error));

function ColorSelect({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (color: ProjectColor) => void;
  label: string;
}) {
  return (
    <div className="relative w-28 shrink-0">
      <ColorDot
        color={value}
        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
      />
      <NativeSelect
        aria-label={label}
        value={value}
        className="pl-7"
        onChange={(event) => onChange(event.target.value as ProjectColor)}
      >
        {PROJECT_COLORS.map((color) => (
          <option key={color} value={color}>
            {COLOR_LABEL[color]}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

function TypeSelect({
  value,
  onChange,
  label,
}: {
  value: StatusTypeValue;
  onChange: (type: StatusTypeValue) => void;
  label: string;
}) {
  return (
    <NativeSelect
      aria-label={label}
      value={value}
      className="w-32 shrink-0"
      onChange={(event) => onChange(event.target.value as StatusTypeValue)}
    >
      {STATUS_TYPES.map((type) => (
        <option key={type} value={type}>
          {STATUS_TYPE_LABEL[type]}
        </option>
      ))}
    </NativeSelect>
  );
}

/** Delete a column, moving its tasks first when it has any. */
function DeleteColumn({
  status,
  others,
  taskCount,
  onCancel,
  onDelete,
  pending,
}: {
  status: StatusJson;
  others: StatusJson[];
  taskCount: number;
  onCancel: () => void;
  onDelete: (moveTo?: string) => void;
  pending: boolean;
}) {
  const id = useId();
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? "");
  return (
    <div className="bg-muted/50 flex flex-col gap-2 rounded-lg p-3 text-sm">
      {taskCount > 0 ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={id}>
            Move {taskCount} {taskCount === 1 ? "task" : "tasks"} from “
            {status.name}” to…
          </Label>
          <NativeSelect
            id={id}
            value={moveTo}
            onChange={(event) => setMoveTo(event.target.value)}
          >
            {others.map((other) => (
              <option key={other.id} value={other.id}>
                {other.name} ({STATUS_TYPE_LABEL[other.type]})
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : (
        <p>Delete “{status.name}”? It has no tasks.</p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          size="sm"
          isPending={pending}
          onClick={() => onDelete(taskCount > 0 ? moveTo : undefined)}
        >
          {taskCount > 0 ? "Move tasks and delete" : "Delete column"}
        </Button>
      </div>
    </div>
  );
}

function ColumnRow({
  status,
  index,
  count,
  taskCount,
  onSave,
  onMove,
  onDeleteRequest,
}: {
  status: StatusJson;
  index: number;
  count: number;
  taskCount: number;
  onSave: (input: UpdateStatusInput) => void;
  onMove: (offset: -1 | 1) => void;
  onDeleteRequest: () => void;
}) {
  const [name, setName] = useState(status.name);

  function saveName() {
    const parsed = statusNameSchema.safeParse(name);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the name.");
      setName(status.name);
      return;
    }
    if (parsed.data !== status.name) onSave({ name: parsed.data });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex shrink-0">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Move ${status.name} earlier`}
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          <ArrowUpIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Move ${status.name} later`}
          disabled={index === count - 1}
          onClick={() => onMove(1)}
        >
          <ArrowDownIcon />
        </Button>
      </div>
      <Input
        aria-label="Column name"
        value={name}
        maxLength={40}
        className="min-w-32 flex-1"
        onChange={(event) => setName(event.target.value)}
        onBlur={saveName}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            saveName();
          }
        }}
      />
      <ColorSelect
        label={`${status.name} color`}
        value={status.color}
        onChange={(color) => onSave({ color })}
      />
      <TypeSelect
        label={`${status.name} type`}
        value={status.type}
        onChange={(type) => onSave({ type })}
      />
      <span className="text-muted-foreground w-14 shrink-0 text-xs tabular-nums">
        {taskCount} {taskCount === 1 ? "task" : "tasks"}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${status.name}`}
        disabled={count <= 1}
        title={count <= 1 ? "A project needs at least one column." : undefined}
        onClick={onDeleteRequest}
      >
        <Trash2Icon />
      </Button>
    </div>
  );
}

function AddColumn({
  projectId,
  disabled,
}: {
  projectId: string;
  disabled: boolean;
}) {
  const create = useCreateStatus(projectId);
  const [name, setName] = useState("");
  const [color, setColor] = useState<ProjectColor>("slate");
  const [type, setType] = useState<StatusTypeValue>("IN_PROGRESS");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = statusNameSchema.safeParse(name);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Name the column.");
      return;
    }
    create.mutate(
      { name: parsed.data, color, type },
      { onSuccess: () => setName(""), onError: toastError }
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <Input
        aria-label="New column name"
        placeholder={
          disabled
            ? `Up to ${MAX_STATUSES_PER_PROJECT} columns`
            : "New column, e.g. Review"
        }
        value={name}
        maxLength={40}
        disabled={disabled}
        className="min-w-32 flex-1"
        onChange={(event) => setName(event.target.value)}
      />
      <ColorSelect label="New column color" value={color} onChange={setColor} />
      <TypeSelect label="New column type" value={type} onChange={setType} />
      <Button type="submit" disabled={disabled} isPending={create.isPending}>
        <PlusIcon data-icon="inline-start" />
        Add
      </Button>
    </form>
  );
}

/**
 * The Columns editor: add, rename, recolor, retype, reorder and delete a
 * project's statuses. A column's type decides what it means: tasks in a
 * Done-type column count as done.
 */
export function ColumnsDialog({
  projectId,
  statuses,
  tasks,
  open,
  onOpenChange,
}: {
  projectId: string;
  statuses: StatusJson[];
  tasks: TaskJson[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateStatus(projectId);
  const reorder = useReorderStatuses(projectId);
  const remove = useDeleteStatus(projectId);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const ordered = sortStatuses(statuses);
  const counts = new Map<string, number>();
  for (const task of tasks) {
    counts.set(task.statusId, (counts.get(task.statusId) ?? 0) + 1);
  }

  function move(index: number, offset: -1 | 1) {
    const ids = ordered.map((status) => status.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + offset, 0, moved!);
    reorder.mutate(ids, { onError: toastError });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setDeletingId(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-2xl md:max-w-2xl lg:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Columns</DialogTitle>
          <DialogDescription>
            Each column has a type. Tasks in a{" "}
            <StatusTypeIcon type="DONE" className="inline" /> Done-type column
            count as done; the others count as open.
          </DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[60dvh] flex-col gap-3 overflow-y-auto py-1">
          {ordered.map((status, index) =>
            deletingId === status.id ? (
              <DeleteColumn
                key={status.id}
                status={status}
                others={ordered.filter((other) => other.id !== status.id)}
                taskCount={counts.get(status.id) ?? 0}
                pending={remove.isPending}
                onCancel={() => setDeletingId(null)}
                onDelete={(moveTo) =>
                  remove.mutate(
                    { id: status.id, moveTo },
                    {
                      onSuccess: () => setDeletingId(null),
                      onError: toastError,
                    }
                  )
                }
              />
            ) : (
              <ColumnRow
                key={`${status.id}:${status.name}`}
                status={status}
                index={index}
                count={ordered.length}
                taskCount={counts.get(status.id) ?? 0}
                onSave={(input) =>
                  update.mutate(
                    { ...input, id: status.id },
                    { onError: toastError }
                  )
                }
                onMove={(offset) => move(index, offset)}
                onDeleteRequest={() => setDeletingId(status.id)}
              />
            )
          )}
        </div>
        <AddColumn
          projectId={projectId}
          disabled={ordered.length >= MAX_STATUSES_PER_PROJECT}
        />
      </DialogContent>
    </Dialog>
  );
}
