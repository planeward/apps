import { KeyRoundIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@repo/ui/components/button";

import type { CodeViewState } from "@/lib/codes";
import { useClaimCode } from "@/lib/queries";

import { CopyField } from "./copy-field";

const MESSAGES: Partial<Record<CodeViewState, string>> = {
  hidden_lapsed:
    "Your membership isn't active, so your access code is hidden. It comes back when your membership does.",
  revoked: "Your access code has been turned off.",
  pool_empty: "There are no codes right now. Check back soon.",
  not_allowed: "Your plan doesn't include an access code.",
};

/** The viewer's access code: claim it, copy it, or why they can't. */
export function AccessCodePanel({
  state,
  value,
  helper,
}: {
  state: CodeViewState;
  value: string | null;
  helper?: string;
}) {
  const claim = useClaimCode();

  if (state === "disabled") return null;

  if (state === "show" && value) {
    return (
      <div className="flex flex-col gap-1.5">
        <CopyField label="Your access code" value={value} />
        {helper ? (
          <p className="text-muted-foreground text-sm">{helper}</p>
        ) : null}
      </div>
    );
  }

  if (state === "can_claim") {
    return (
      <div className="flex flex-col items-start gap-2">
        <Button
          isPending={claim.isPending}
          onClick={() =>
            claim.mutate(undefined, {
              onError: (error) => toast.error(error.message),
            })
          }
        >
          <KeyRoundIcon />
          Get my access code
        </Button>
        {helper ? (
          <p className="text-muted-foreground text-sm">{helper}</p>
        ) : null}
      </div>
    );
  }

  return (
    <p role="status" className="text-muted-foreground text-sm">
      {MESSAGES[state]}
    </p>
  );
}
