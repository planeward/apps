import { useId, useState } from "react";

import { Trash2Icon } from "lucide-react";

import { Button } from "@repo/ui/components/button";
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

import { sortStatuses } from "@/lib/board-state";
import { PRIORITY_LABEL, STATUS_TYPE_LABEL } from "@/lib/display";
import { errorMessage } from "@/lib/queries";
import {
  TASK_PRIORITIES,
  updateTaskSchema,
  type UpdateTaskInput,
} from "@/lib/task-input";
import type { StatusJson, TaskJson } from "@/lib/types";

import { NativeSelect } from "./bits";

/**
 * A side sheet for one task: title, status, priority, due date and
 * description. Read-only when `onSave` is omitted.
 */
export function TaskSheet({
  task,
  statuses,
  onClose,
  onSave,
  onDelete,
}: {
  task: TaskJson | null;
  statuses: StatusJson[];
  onClose: () => void;
  onSave?: (input: UpdateTaskInput) => Promise<void>;
  onDelete?: () => void;
}) {
  return (
    <Dialog open={task !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="top-0 right-0 left-auto h-dvh max-h-dvh w-full max-w-md translate-x-0 translate-y-0 content-start overflow-y-auto rounded-none sm:max-w-md md:max-w-md lg:max-w-md">
        {task ? (
          <TaskForm
            key={task.id}
            task={task}
            statuses={statuses}
            onSave={onSave}
            onDelete={onDelete}
            onDone={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({
  task,
  statuses,
  onSave,
  onDelete,
  onDone,
}: {
  task: TaskJson;
  statuses: StatusJson[];
  onSave?: (input: UpdateTaskInput) => Promise<void>;
  onDelete?: () => void;
  onDone: () => void;
}) {
  const id = useId();
  const readOnly = !onSave;
  const [values, setValues] = useState({
    title: task.title,
    description: task.description,
    statusId: task.statusId,
    priority: task.priority,
    dueDate: task.dueDate ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!onSave) return;
    const changes: Record<string, unknown> = {};
    if (values.title !== task.title) changes.title = values.title;
    if (values.description !== task.description) {
      changes.description = values.description;
    }
    if (values.priority !== task.priority) changes.priority = values.priority;
    if (values.statusId !== task.statusId) changes.statusId = values.statusId;
    if ((values.dueDate || null) !== task.dueDate) {
      changes.dueDate = values.dueDate || null;
    }
    if (Object.keys(changes).length === 0) return onDone();
    const parsed = updateTaskSchema.safeParse(changes);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSave(parsed.data);
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{readOnly ? task.title : "Edit task"}</DialogTitle>
        <DialogDescription>
          {readOnly ? "Read-only." : "Changes save when you select Save."}
        </DialogDescription>
      </DialogHeader>
      <fieldset disabled={readOnly} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-title`}>Title</Label>
          <Input
            id={`${id}-title`}
            value={values.title}
            maxLength={200}
            onChange={(event) =>
              setValues({ ...values, title: event.target.value })
            }
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-status`}>Status</Label>
            <NativeSelect
              id={`${id}-status`}
              value={values.statusId}
              onChange={(event) =>
                setValues({ ...values, statusId: event.target.value })
              }
            >
              {sortStatuses(statuses).map((status) => (
                <option key={status.id} value={status.id}>
                  {status.name} ({STATUS_TYPE_LABEL[status.type]})
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-priority`}>Priority</Label>
            <NativeSelect
              id={`${id}-priority`}
              value={values.priority}
              onChange={(event) =>
                setValues({
                  ...values,
                  priority: event.target.value as TaskJson["priority"],
                })
              }
            >
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {PRIORITY_LABEL[priority]}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-due`}>Due date</Label>
          <div className="flex gap-2">
            <Input
              id={`${id}-due`}
              type="date"
              value={values.dueDate}
              onChange={(event) =>
                setValues({ ...values, dueDate: event.target.value })
              }
            />
            {values.dueDate && !readOnly ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setValues({ ...values, dueDate: "" })}
              >
                Clear
              </Button>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-description`}>Description</Label>
          <Textarea
            id={`${id}-description`}
            value={values.description}
            maxLength={5000}
            rows={8}
            placeholder={readOnly ? "No description." : "Plain text"}
            onChange={(event) =>
              setValues({ ...values, description: event.target.value })
            }
          />
        </div>
      </fieldset>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      {readOnly ? null : (
        <DialogFooter className="sm:justify-between">
          {onDelete ? (
            <Button type="button" variant="destructive" onClick={onDelete}>
              <Trash2Icon data-icon="inline-start" />
              Delete
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" isPending={pending}>
            Save
          </Button>
        </DialogFooter>
      )}
    </form>
  );
}
