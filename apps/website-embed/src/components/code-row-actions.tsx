import { useId, useState } from "react";

import {
  BanIcon,
  EllipsisIcon,
  RotateCcwIcon,
  Trash2Icon,
  UndoIcon,
  UserPlusIcon,
} from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

import {
  useCodeAction,
  useMemberSearch,
  type CodeActionInput,
} from "@/lib/queries";
import type { AccessCodeRowJson } from "@/lib/types";
import { useDebounced } from "@/lib/use-debounced";

type DialogKind = "revoke" | "assign" | "delete" | null;

function AssignDialog({
  open,
  onOpenChange,
  onAssign,
  isPending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAssign: (memberId: string) => void;
  isPending: boolean;
}) {
  const id = useId();
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim(), 250);
  const members = useMemberSearch(query, open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign code</DialogTitle>
          <DialogDescription>
            Give this code to an active member. They see it the next time they
            open the channel.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-search`}>Member</Label>
          <Input
            id={`${id}-search`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name"
            autoComplete="off"
          />
        </div>
        <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {members.isPending ? (
            <li className="text-muted-foreground p-2 text-sm">Searching…</li>
          ) : members.isError ? (
            <li role="alert" className="text-destructive p-2 text-sm">
              {members.error.message}
            </li>
          ) : members.data.length === 0 ? (
            <li className="text-muted-foreground p-2 text-sm">
              No active members match.
            </li>
          ) : (
            members.data.map((member) => (
              <li key={member.id}>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => onAssign(member.id)}
                  className="hover:bg-muted focus-visible:bg-muted flex w-full items-center gap-2 rounded-md p-2 text-left text-sm outline-none disabled:opacity-50"
                >
                  {member.avatar ? (
                    <img
                      src={member.avatar}
                      alt=""
                      className="size-6 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="bg-muted flex size-6 items-center justify-center rounded-full text-xs font-medium"
                    >
                      {member.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  {member.name}
                </button>
              </li>
            ))
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function RevokeDialog({
  open,
  onOpenChange,
  onRevoke,
  isPending,
  holder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRevoke: (reason: string) => void;
  isPending: boolean;
  holder: string | null;
}) {
  const id = useId();
  const [reason, setReason] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onRevoke(reason);
          }}
        >
          <DialogHeader>
            <DialogTitle>Turn off code?</DialogTitle>
            <DialogDescription>
              {holder
                ? `${holder} will see “Your access code has been turned off” and can't claim another.`
                : "Nobody can claim this code until you restore it."}{" "}
              This only changes what members see here: turn the code off in the
              tool that accepts it too.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-reason`}>Reason (staff only)</Label>
            <Input
              id={`${id}-reason`}
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Refunded"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="destructive" isPending={isPending}>
              Turn off
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  open,
  onOpenChange,
  onDelete,
  isPending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  isPending: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete code?</DialogTitle>
          <DialogDescription>
            It’s removed from the pool. Nobody has claimed it.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            isPending={isPending}
            onClick={onDelete}
          >
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Row menu for one code: revoke, restore, release, assign, delete. */
export function CodeRowActions({
  channelId,
  code,
}: {
  channelId: string;
  code: AccessCodeRowJson;
}) {
  const [dialog, setDialog] = useState<DialogKind>(null);
  const action = useCodeAction(channelId);

  function run(input: CodeActionInput, success: string) {
    action.mutate(
      { codeId: code.id, input },
      {
        onSuccess: () => {
          toast.success(success);
          setDialog(null);
        },
        onError: (error) => toast.error(error.message),
      }
    );
  }

  const label = `Actions for code ${code.codeMasked}`;
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-sm" aria-label={label}>
              <EllipsisIcon />
            </Button>
          }
        />
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuGroup>
            {code.status === "available" ? (
              <DropdownMenuItem onClick={() => setDialog("assign")}>
                <UserPlusIcon />
                Assign…
              </DropdownMenuItem>
            ) : null}
            {code.status === "claimed" ? (
              <DropdownMenuItem
                onClick={() => run({ action: "release" }, "Code released")}
              >
                <UndoIcon />
                Release to pool
              </DropdownMenuItem>
            ) : null}
            {code.status === "revoked" ? (
              <DropdownMenuItem
                onClick={() => run({ action: "restore" }, "Code restored")}
              >
                <RotateCcwIcon />
                Restore
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuGroup>
          {code.status !== "revoked" ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setDialog("revoke")}
                >
                  <BanIcon />
                  Turn off…
                </DropdownMenuItem>
                {code.status === "available" ? (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDialog("delete")}
                  >
                    <Trash2Icon />
                    Delete
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuGroup>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <AssignDialog
        open={dialog === "assign"}
        onOpenChange={closeDialog}
        isPending={action.isPending}
        onAssign={(memberId) =>
          run({ action: "assign", memberId }, "Code assigned")
        }
      />
      <RevokeDialog
        open={dialog === "revoke"}
        onOpenChange={closeDialog}
        isPending={action.isPending}
        holder={code.memberName}
        onRevoke={(reason) =>
          run(
            { action: "revoke", ...(reason.trim() ? { reason } : {}) },
            "Code turned off"
          )
        }
      />
      <DeleteDialog
        open={dialog === "delete"}
        onOpenChange={closeDialog}
        isPending={action.isPending}
        onDelete={() => run({ action: "delete" }, "Code deleted")}
      />
    </>
  );
}
