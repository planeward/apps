import { useQuery } from "@tanstack/react-query";
import { ChartBarIcon, CircleDotIcon, UsersIcon, VoteIcon } from "lucide-react";

import { Skeleton } from "@repo/ui/components/skeleton";
import { StatsCard } from "@repo/ui/components/stats-card";

import { queryKeys, useApi } from "@/lib/queries";
import type {
  DashboardStats,
  InstallationJson,
  WebhookDeliveryJson,
} from "@/lib/types";

import { DeliveriesCard } from "./deliveries-card";
import { InstallationCard } from "./installation-card";

type DashboardResponse = {
  data: {
    installation: InstallationJson | null;
    deliveries: WebhookDeliveryJson[];
    stats: DashboardStats;
  };
};

function useDashboard() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.dashboardStats,
    queryFn: () => api<DashboardResponse>("/api/dashboard").then((r) => r.data),
  });
}

export function DashboardStatsGrid() {
  const query = useDashboard();
  if (query.isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <p role="alert" className="text-destructive text-sm">
        {query.error.message}
      </p>
    );
  }
  const { stats } = query.data;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatsCard
        title="Polls"
        value={stats.polls}
        description="All channels"
        icon={ChartBarIcon}
      />
      <StatsCard
        title="Open polls"
        value={stats.openPolls}
        description="Taking votes now"
        icon={CircleDotIcon}
      />
      <StatsCard
        title="Ballots"
        value={stats.ballots30d}
        description="Cast in the last 30 days"
        icon={VoteIcon}
      />
      <StatsCard
        title="Voters"
        value={stats.voters30d}
        description="In the last 30 days"
        icon={UsersIcon}
      />
    </div>
  );
}

export function DashboardSetupCards() {
  const query = useDashboard();
  if (!query.data) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <InstallationCard installation={query.data.installation} />
      <DeliveriesCard deliveries={query.data.deliveries} />
    </div>
  );
}
