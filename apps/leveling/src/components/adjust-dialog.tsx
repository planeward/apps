import { useState } from "react";

import { toast } from "sonner";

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

import { formatXp } from "@/lib/format";
import { useAdjustXp } from "@/lib/queries";
import type { DashboardMemberJson } from "@/lib/types";

/** Give or take XP from one member (`xp.adjust`, checked again by the API). */
export function AdjustDialog({
  member,
  onOpenChange,
}: {
  member: DashboardMemberJson | null;
  onOpenChange: (open: boolean) => void;
}) {
  const adjust = useAdjustXp();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const value = Number(amount);
  const valid =
    /^-?\d+$/.test(amount.trim()) &&
    value !== 0 &&
    Math.abs(value) <= 100_000 &&
    reason.trim().length > 0;

  function close(open: boolean) {
    if (!open) {
      setAmount("");
      setReason("");
      setError(null);
    }
    onOpenChange(open);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!member || !valid) return;
    setError(null);
    adjust.mutate(
      { memberId: member.memberId, amount: value, reason: reason.trim() },
      {
        onSuccess: (result) => {
          toast.success(`${member.name} now has ${formatXp(result.xp)}`);
          close(false);
        },
        onError: (cause) => setError(cause.message),
      }
    );
  }

  return (
    <Dialog open={member !== null} onOpenChange={close}>
      <DialogContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Adjust XP</DialogTitle>
            <DialogDescription>
              {member
                ? `${member.name} has ${formatXp(member.xp)}. Use a negative number to take XP away. Levelling up sends the usual notification; levelling down is silent.`
                : null}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adjust-amount">Amount</Label>
            <Input
              id="adjust-amount"
              inputMode="numeric"
              placeholder="e.g. 50 or -20"
              value={amount}
              onChange={(event) =>
                setAmount(event.target.value.replace(/[^\d-]/g, ""))
              }
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adjust-reason">Reason</Label>
            <Textarea
              id="adjust-reason"
              value={reason}
              maxLength={200}
              rows={2}
              placeholder="Shown to the member in their recent XP"
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => close(false)}
              disabled={adjust.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!valid}
              isPending={adjust.isPending}
            >
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
