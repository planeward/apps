import { useEffect, useState } from "react";

import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Skeleton } from "@repo/ui/components/skeleton";

import { rulesSchema, type XpRules } from "@/lib/levels/xp";
import { useDashboardRules, useSaveRules } from "@/lib/queries";

const FIELDS: { key: keyof XpRules; label: string; hint?: string }[] = [
  { key: "message", label: "Message posted" },
  {
    key: "reaction",
    label: "Reaction received",
    hint: "Credited to the author",
  },
  { key: "module", label: "Lesson completed" },
  { key: "course", label: "Course completed" },
  { key: "eventAttended", label: "Event attended" },
  { key: "eventLeftEarly", label: "Event, left early" },
  {
    key: "chatDailyCap",
    label: "Daily chat cap",
    hint: "Message and reaction XP per member per UTC day; 0 for no cap",
  },
];

type Draft = Record<keyof XpRules, string>;

const toDraft = (rules: XpRules): Draft =>
  Object.fromEntries(
    FIELDS.map((field) => [field.key, String(rules[field.key])])
  ) as Draft;

/** XP per activity (`levels.manage` to save). Applies to new activity only. */
export function RulesForm({ canManage }: { canManage: boolean }) {
  const rules = useDashboardRules();
  const save = useSaveRules();
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (rules.data) setDraft(toDraft(rules.data));
  }, [rules.data]);

  const parsed = draft
    ? rulesSchema.safeParse(
        Object.fromEntries(
          FIELDS.map((field) => [
            field.key,
            draft[field.key].trim() === ""
              ? Number.NaN
              : Number(draft[field.key]),
          ])
        )
      )
    : null;
  const dirty =
    parsed?.success && rules.data
      ? JSON.stringify(toDraft(parsed.data)) !==
        JSON.stringify(toDraft(rules.data))
      : false;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed?.success) return;
    save.mutate(parsed.data, {
      onSuccess: () => toast.success("XP rules saved"),
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>XP rules</CardTitle>
        <CardDescription>
          XP per activity. Changes apply to new activity; XP already earned
          stays.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rules.isPending || !draft ? (
          <Skeleton className="h-64 w-full" />
        ) : rules.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {rules.error.message}
          </p>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {FIELDS.map((field) => (
                <div key={field.key} className="flex flex-col gap-1.5">
                  <Label htmlFor={`rule-${field.key}`}>{field.label}</Label>
                  <Input
                    id={`rule-${field.key}`}
                    inputMode="numeric"
                    className="tabular-nums"
                    value={draft[field.key]}
                    disabled={!canManage || save.isPending}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        [field.key]: event.target.value.replace(/[^\d]/g, ""),
                      })
                    }
                  />
                  {field.hint ? (
                    <span className="text-muted-foreground text-xs">
                      {field.hint}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
            {parsed && !parsed.success ? (
              <p role="alert" className="text-destructive text-sm">
                Use whole numbers up to 10,000 (100,000 for the cap).
              </p>
            ) : null}
            {canManage ? (
              <Button
                type="submit"
                className="self-end"
                disabled={!dirty || !parsed?.success}
                isPending={save.isPending}
              >
                Save rules
              </Button>
            ) : (
              <p className="text-muted-foreground text-sm">
                You need the <strong>Manage levels</strong> permission to change
                the rules.
              </p>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
