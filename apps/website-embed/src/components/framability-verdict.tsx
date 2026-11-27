import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";

import type { FramabilityResult, FramabilityVerdict } from "@/lib/framability";

const LABELS: Record<
  FramabilityVerdict,
  { label: string; variant: "green" | "yellow" | "red" | "gray" }
> = {
  embeddable: { label: "Can be embedded", variant: "green" },
  restricted: { label: "Embedding restricted", variant: "yellow" },
  blocked: { label: "Can't be embedded", variant: "red" },
  unknown: { label: "Couldn't check", variant: "gray" },
};

export function VerdictBadge({ verdict }: { verdict: FramabilityVerdict }) {
  const { label, variant } = LABELS[verdict];
  return <Badge variant={variant}>{label}</Badge>;
}

/** The server's framability check, with a way to switch to a Launch card. */
export function FramabilityVerdictView({
  result,
  mode,
  onUseLaunch,
}: {
  result: FramabilityResult;
  mode: "embed" | "launch";
  onUseLaunch: () => void;
}) {
  return (
    <div className="bg-muted/40 flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <VerdictBadge verdict={result.verdict} />
        {result.finalUrl ? (
          <span className="text-muted-foreground truncate font-mono text-xs">
            {result.finalUrl}
          </span>
        ) : null}
      </div>
      <ul className="text-muted-foreground list-disc pl-5">
        {result.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      {result.suggestedMode === "launch" && mode === "embed" ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={onUseLaunch}
        >
          Use Launch card
        </Button>
      ) : null}
    </div>
  );
}
