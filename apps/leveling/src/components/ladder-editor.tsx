import { useEffect, useState } from "react";

import { PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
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

import { formatNumber } from "@/lib/format";
import { ANNOUNCE_TEMPLATE_MAX } from "@/lib/levels/announce";
import {
  DEFAULT_LADDER,
  ladderSchema,
  levelColor,
  MAX_LEVEL_NAME,
  MAX_LEVELS,
  type Ladder,
} from "@/lib/levels/ladder";
import { useLadderSync, useSaveLadder } from "@/lib/queries";
import type { DashboardLadderJson } from "@/lib/types";

import { ProgressBar } from "./progress-bar";

type Row = { id: string; name: string; minXp: string; message: string };

let nextId = 0;
const toRows = (ladder: Ladder): Row[] =>
  ladder.map((rung) => ({
    id: `row-${(nextId += 1)}`,
    name: rung.name,
    minXp: String(rung.minXp),
    message: rung.announceMessage ?? "",
  }));

function toLadder(rows: Row[]) {
  return ladderSchema.safeParse(
    rows.map((row, index) => ({
      name: row.name,
      minXp: row.minXp.trim() === "" ? Number.NaN : Number(row.minXp),
      // Level 1 is never announced.
      announceMessage: index === 0 ? undefined : row.message,
    }))
  );
}

/**
 * Edit the ladder (`levels.manage`), then re-sync badges in batches of 25
 * members with a progress bar. The server re-checks the permission.
 */
export function LadderEditor({
  data,
  canManage,
}: {
  data: DashboardLadderJson;
  canManage: boolean;
}) {
  const [rows, setRows] = useState<Row[]>(() => toRows(data.ladder));
  const save = useSaveLadder();
  const { progress, run } = useLadderSync();

  // Pick up the server's ladder after a save or refetch, unless mid-edit.
  const serverKey = JSON.stringify(data.ladder);
  const [syncedKey, setSyncedKey] = useState(serverKey);
  useEffect(() => {
    if (serverKey !== syncedKey) {
      setRows(toRows(data.ladder));
      setSyncedKey(serverKey);
    }
  }, [serverKey]);

  const parsed = toLadder(rows);
  const dirty = parsed.success
    ? JSON.stringify(parsed.data) !== serverKey
    : true;
  const firstError = parsed.success ? null : parsed.error.issues[0];

  function update(id: string, patch: Partial<Row>) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  }

  function addLevel() {
    setRows((current) => {
      const last = current[current.length - 1];
      const lastXp = last ? Number(last.minXp) || 0 : 0;
      return [
        ...current,
        ...toRows([
          {
            name: `Level ${current.length + 1}`,
            minXp: Math.max(lastXp * 2, lastXp + 10),
          },
        ]),
      ];
    });
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!parsed.success) return;
    save.mutate(parsed.data, {
      onSuccess: (saved) => {
        toast.success("Ladder saved");
        void run(saved.pendingSync);
      },
      onError: (error) => toast.error(error.message),
    });
  }

  const busy = save.isPending || progress.running;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Level ladder</CardTitle>
        <CardDescription>
          Up to {MAX_LEVELS} levels. Each level is a badge (<code>level-1</code>
          , <code>level-2</code>…), and a member holds the one for their XP.
          Saving re-checks every member’s badge without sending notifications. A
          level’s own level-up message replaces the template in Level-up
          messages.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="text-muted-foreground grid grid-cols-[2rem_minmax(0,1fr)_7rem_2rem] gap-2 text-xs font-medium">
            <span>#</span>
            <span>Name</span>
            <span>From XP</span>
            <span className="sr-only">Remove</span>
          </div>
          <ol className="flex flex-col gap-2">
            {rows.map((row, index) => (
              <li
                key={row.id}
                className="grid grid-cols-[2rem_minmax(0,1fr)_7rem_2rem] items-center gap-2"
              >
                <span
                  aria-hidden
                  className="flex size-7 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: levelColor(index + 1) }}
                >
                  {index + 1}
                </span>
                <Label htmlFor={`${row.id}-name`} className="sr-only">
                  Level {index + 1} name
                </Label>
                <Input
                  id={`${row.id}-name`}
                  value={row.name}
                  maxLength={MAX_LEVEL_NAME}
                  disabled={!canManage || busy}
                  onChange={(event) =>
                    update(row.id, { name: event.target.value })
                  }
                />
                <Label htmlFor={`${row.id}-xp`} className="sr-only">
                  Level {index + 1} starts at XP
                </Label>
                <Input
                  id={`${row.id}-xp`}
                  inputMode="numeric"
                  className="tabular-nums"
                  value={row.minXp}
                  disabled={!canManage || busy || index === 0}
                  onChange={(event) =>
                    update(row.id, {
                      minXp: event.target.value.replace(/[^\d]/g, ""),
                    })
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove level ${index + 1}`}
                  disabled={!canManage || busy || rows.length <= 1}
                  onClick={() =>
                    setRows((current) =>
                      current.filter((item) => item.id !== row.id)
                    )
                  }
                >
                  <Trash2Icon />
                </Button>
                {index > 0 && (canManage || row.message) ? (
                  <>
                    <Label htmlFor={`${row.id}-message`} className="sr-only">
                      Level {index + 1} level-up message
                    </Label>
                    <Input
                      id={`${row.id}-message`}
                      className="col-start-2 col-end-4 h-7 text-xs"
                      value={row.message}
                      maxLength={ANNOUNCE_TEMPLATE_MAX}
                      placeholder="Level-up message (optional, replaces the template)"
                      disabled={!canManage || busy}
                      onChange={(event) =>
                        update(row.id, { message: event.target.value })
                      }
                    />
                  </>
                ) : null}
              </li>
            ))}
          </ol>

          {firstError && canManage ? (
            <p role="alert" className="text-destructive text-sm">
              {firstError.message}
            </p>
          ) : null}

          {canManage ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || rows.length >= MAX_LEVELS}
                  onClick={addLevel}
                >
                  <PlusIcon /> Add level
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setRows(toRows(DEFAULT_LADDER))}
                >
                  <RotateCcwIcon /> Default ladder
                </Button>
              </div>
              <Button
                type="submit"
                disabled={busy || !dirty || !parsed.success}
                isPending={save.isPending}
              >
                Save ladder
              </Button>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              You need the <strong>Manage levels</strong> permission to edit the
              ladder.
            </p>
          )}
        </form>

        {progress.running || progress.error ? (
          <div className="mt-4 flex flex-col gap-2" aria-live="polite">
            <div className="flex justify-between gap-2 text-sm">
              <span>
                {progress.error
                  ? "Badge update stopped"
                  : progress.phase === "badges" || progress.phase === null
                    ? "Updating level badges…"
                    : "Re-checking members’ badges…"}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {formatNumber(progress.done)} of {formatNumber(progress.total)}
              </span>
            </div>
            <ProgressBar
              value={progress.total === 0 ? 0 : progress.done / progress.total}
              label="Badge re-sync"
            />
            {progress.error ? (
              <p role="alert" className="text-destructive text-sm">
                {progress.error}
              </p>
            ) : null}
          </div>
        ) : null}

        {!progress.running && data.pendingSync > 0 && canManage ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
            <span>
              {formatNumber(data.pendingSync)}{" "}
              {data.pendingSync === 1
                ? "member still needs"
                : "members still need"}{" "}
              a badge re-check.
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void run(data.pendingSync)}
            >
              Resume
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
