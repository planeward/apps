import { Badge } from "@repo/ui/components/badge";

import type { PageStatus } from "@/lib/page-model";

const LABELS: Record<
  PageStatus,
  { label: string; variant: "gray" | "yellow" | "green" | "blue" }
> = {
  empty: { label: "Empty", variant: "gray" },
  "draft-only": { label: "Draft, not published", variant: "yellow" },
  published: { label: "Published", variant: "green" },
  changes: { label: "Unpublished changes", variant: "blue" },
};

export function StatusBadge({ status }: { status: PageStatus }) {
  const { label, variant } = LABELS[status];
  return <Badge variant={variant}>{label}</Badge>;
}
