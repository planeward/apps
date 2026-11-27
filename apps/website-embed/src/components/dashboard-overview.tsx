import type { DashboardJson } from "@/lib/types";

import { DeliveriesCard } from "./deliveries-card";
import { InstallationCard } from "./installation-card";

/** Installation record and recent webhooks, for setup and debugging. */
export function DashboardSetupCards({ data }: { data: DashboardJson }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InstallationCard installation={data.installation} />
      <DeliveriesCard deliveries={data.deliveries} />
    </div>
  );
}
