import { Skeleton } from "@repo/ui/components/skeleton";

import type { InstallationJson, WebhookDeliveryJson } from "@/lib/types";
import { useViewerJson } from "@/lib/use-viewer-json";

import { DeliveriesCard } from "./deliveries-card";
import { InstallationCard } from "./installation-card";

type DashboardResponse = {
  data: {
    installation: InstallationJson | null;
    deliveries: WebhookDeliveryJson[];
  };
};

/** The installation record and recent webhook deliveries. */
export function DashboardSetupCards() {
  const result = useViewerJson<DashboardResponse>("/api/dashboard");

  if (result.status === "loading") {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (result.status === "error") {
    return (
      <p role="alert" className="text-destructive text-sm">
        {result.error}
      </p>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InstallationCard installation={result.data.data.installation} />
      <DeliveriesCard deliveries={result.data.data.deliveries} />
    </div>
  );
}
