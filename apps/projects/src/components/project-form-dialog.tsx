import { useId, useState } from "react";

import { CheckIcon } from "lucide-react";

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
import { cn } from "@repo/ui/lib/utils";

import { COLOR_LABEL, COLOR_SWATCH } from "@/lib/display";
import { errorMessage } from "@/lib/queries";
import {
  createProjectSchema,
  PROJECT_COLORS,
  type ProjectColor,
} from "@/lib/task-input";

export type ProjectFormValues = {
  name: string;
  description: string;
  color: ProjectColor;
};

export function ColorPicker({
  value,
  onChange,
}: {
  value: ProjectColor;
  onChange: (color: ProjectColor) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-2">
      {PROJECT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={COLOR_LABEL[color]}
          onClick={() => onChange(color)}
          className={cn(
            "focus-visible:ring-ring/50 flex size-7 items-center justify-center rounded-full text-white outline-none focus-visible:ring-[3px]",
            COLOR_SWATCH[color],
            value === color && "ring-foreground ring-2 ring-offset-2"
          )}
        >
          {value === color ? <CheckIcon className="size-4" /> : null}
        </button>
      ))}
    </div>
  );
}

/** Create a project, or rename / describe / recolor one. */
export function ProjectFormDialog({
  open,
  onOpenChange,
  title,
  submitLabel,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  submitLabel: string;
  initial?: ProjectFormValues;
  onSubmit: (values: ProjectFormValues) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <ProjectForm
            title={title}
            submitLabel={submitLabel}
            initial={initial}
            onSubmit={async (values) => {
              await onSubmit(values);
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm({
  title,
  submitLabel,
  initial,
  onSubmit,
}: {
  title: string;
  submitLabel: string;
  initial?: ProjectFormValues;
  onSubmit: (values: ProjectFormValues) => Promise<void>;
}) {
  const id = useId();
  const [values, setValues] = useState<ProjectFormValues>(
    initial ?? { name: "", description: "", color: "blue" }
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = createProjectSchema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSubmit(parsed.data);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          Only you can see it unless you share it with coaches.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>Name</Label>
        <Input
          id={`${id}-name`}
          value={values.name}
          maxLength={120}
          autoFocus
          onChange={(event) =>
            setValues({ ...values, name: event.target.value })
          }
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-description`}>Description</Label>
        <Textarea
          id={`${id}-description`}
          value={values.description}
          maxLength={2000}
          rows={3}
          placeholder="Optional: what does done look like?"
          onChange={(event) =>
            setValues({ ...values, description: event.target.value })
          }
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Color</Label>
        <ColorPicker
          value={values.color}
          onChange={(color) => setValues({ ...values, color })}
        />
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" isPending={pending}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
